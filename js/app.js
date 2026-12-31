/* 畫面：填表、拖檔、校正紀錄、產生 PDF */
(function () {
  'use strict';
  const { num, ok, fix } = Calc;
  const { JAW, FS, FS2, VK, ANG } = L2;
  const MODS = { L1: L1M, L2, L1Y, L2Y, L1R: Repair.L1R, L2R: Repair.L2R }, BASES = { L1: L1M.BASE, L2: L2.BASE, L1Y: L1Y.BASE, L2Y: L2Y.BASE };
  const isY = m => /Y$/.test(m), mac = () => mk.slice(0, 2), isMo = m => m === 'L1' || m === 'L2';      // L1Y、L2Y 是年度
  const steps = document.querySelector('#steps'); let pg = 0;      // 月報、年報分成幾個分頁，pg 是目前這頁
  let mk = 'L2', M = L2, rk = 'L2', fx = false, cx = {}; // mk 是機器，rk 是報告種類；維修後檢測的 rk 是 L1R、L2R，fx 為真
  const kindTo = k => { rk = k; fx = /R$/.test(k); mk = k.replace(/R$/, ''); M = MODS[k]; };
  const HERE = document.currentScript.src;
  const $ = s => document.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ymd = d => String(d || '').replace(/-/g, '.');
  const today = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
  const get = (o, p) => p.split('.').reduce((a, k) => (a === undefined || a === null ? a : a[k]), o);
  const set = (o, p, v) => { const k = p.split('.'), l = k.pop(); k.reduce((a, x) => a[x], o)[l] = v; };
  const cals = () => Object.values(Store.d.cal), org = () => Store.d.conf.org || {};

  const NAME = { L1: 'L1 月報', L2: 'L2 月報', L1Y: 'L1 年度', L2Y: 'L2 年度', L1R: 'L1 維修後檢測', L2R: 'L2 維修後檢測' };
  const titleOf = r => (/R$/.test(r.m) && r.kind === 'cal' ? `${r.m.slice(0, 2)} 年度校驗後檢測` : NAME[r.m]);
  let want = null, flt = '', grpNow = '';                   // want：首頁指定要開哪一份
  let undo = null, more = false, tab = 'l2', rep = null, last = {}, vm = null, pd = null, pv = null, A = { files: [], pick: {} }, DL = null, timer = 0, orgTimer = 0, changed = false;

  const ND = 'N<sub>D,W</sub>', NK = 'N<sub>K</sub>', NG = 'N<sub>gas</sub>', PEL = 'P<sub>elec</sub>', AI = 'A<sub>ion</sub>';

  /* ================= 共用小零件 ================= */
  const id = (fm, f) => `${fm}-${f.replace(/\./g, '-')}`;
  const tidy = s => String(s).replace(/<small>[^<]*<output[\s\S]*?<\/small>/g, '').replace(/<small>(.*?)<\/small>/g, ' $1').replace(/<[^>]+>/g, '');   // 給讀螢幕的名稱，不要有標籤
  const inp = (fm, f, lab, ph = ' ') => `<td><input data-f="${f}" id="${id(fm, f)}" data-n inputmode="decimal" autocomplete="off" placeholder="${ph}" aria-label="${esc(tidy(lab))}"></td>`;
  const txt = (fm, f, lab, ph) => `<td><input data-f="${f}" id="${id(fm, f)}" autocomplete="off" placeholder="${ph}" aria-label="${esc(tidy(lab))}"></td>`;
  const one = (fm, f, lab, ph = ' ', n = 1) => txt(fm, f, lab, ph).replace(/<\/?td>/g, '').replace('<input', `<input class="box"${n ? ' data-n inputmode="decimal"' : ''}`);
  const out = (k, u = '') => `<td><output data-o="${k}"></output>${u}</td>`;
  const bt = (k, doc) => `<button type="button" class="bs" data-b="${k}" data-doc="${doc}"></button>`;
  const bas = (k, doc = 'L2') => `<td>${bt(k, doc)}</td>`;
  const say = t => `<td class="say">${t}</td>`;
  const tr = (h, cells, c = '') => `<tr${c ? ` class="${c}"` : ''}><th scope="row">${h}</th>${cells.join('')}</tr>`;
  const hd = (a, t = '') => `<thead><tr><th>${t}</th>${a.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead>`;
  const st = (s, t = 'button') => `<${t} class="st"${t === 'button' ? ' type="button"' : ''} data-st="${s}"></${t}>`;      // 還有幾格沒填，按了跳過去
  // 一個表可以分成好幾段（例如 5 cm、15 cm），段落標題寫擺位
  const seg = (key, n, t, sub, rows, c = '') => `<tbody${key ? ` id="s-${key}"` : ''}><tr class="seg"><th colspan="${n + 1}">${c ? st(c) : ''}<b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</th></tr>${rows}</tbody>`;
  // cols：i 是輸入格、o 是只看的格；手機上 o 縮窄，讓數字放得下
  const tbl = (head, body, first = 92, down = '', cols = '') => `<table${down ? ` data-down="${down}"` : ''}${cols ? ' class="tight"' : ''}><colgroup><col style="width:${first}px">${[...cols].map(c => `<col class="${c}">`).join('')}</colgroup>${head}${body}</table>`;
  // 劑量頁一個項目一張卡；同一欄的卡包在 data-down 裡，Enter 會跨卡往下走
  const card = (head, w, key, n, t, sub, rows, c, more = '', after = '') => `<section class="pan" data-s="${key || 'a1'}"${key ? ` id="s-${key}"` : ''}><h2><b>${t}</b><small>${sub}</small>${st(c)}</h2>${tbl(head, `<tbody>${rows}</tbody>${more}`, w)}${after}</section>`;
  const pan = (inner, c = '') => `<div class="pan${c ? ' ' + c : ''}">${inner}</div>`;
  const sec = (key, t, sub, body, c = '', act = '') => `<section class="pan${c ? ' ' + c : ''}" data-s="${key}" id="s-${key}"><h2><b>${t}</b><small>${sub}</small>${act}${st(key)}</h2>${body}</section>`;
  const out0 = k => `<output data-o="b.${k}"></output> mm`;
  // 疊法顏色：藍＝跟輸出劑量同一個疊法，綠＝光子第二個深度，琥珀＝電子 dmax，紫＝電子 d80，灰＝有假體
  const kc = (c, h) => h.replace(/class="(pan|cols)/, `class="$1 k-${c}`);
  const sk = t => `<span class="sk">${t}</span>`;
  const skf = v => { const m = /^\s*(\d+(?:\.\d+)?)\s*\(([A-Z]+)\)\s*$/.exec(String(v)); return m ? `${[...m[2]].join('+')} ${m[1]} mm` : v; };
  const KLG = [['b', '同輸出劑量的疊法'], ['g', '光子第二個深度'], ['a', '電子 dmax'], ['p', '電子 d80'], ['k', '有假體']];
  const klg = (ks = 'bgap') => `<p class="klg">${KLG.filter(([k]) => ks.includes(k)).map(([k, t]) => `<span class="k-${k}">${t}</span>`).join('')}</p>`;
  const maxi = (k, sign) => `<p class="maxi">最大誤差<b><output data-o="${k}"></output> mm</b><span data-tip="${k}"></span></p>`;
  const yn = (f, a) => `<span class="yn">${a.map(([v, t]) => `<label><input type="radio" name="r-${f}" id="${mk.toLowerCase()}-${f}-${v}" data-f="${f}" value="${v}">${t}</label>`).join('')}</span>`;
  const line = (t, x) => `<div class="line"><span>${t}</span>${x}</div>`;

  // 儀器與溫壓：月報與 Point dose 共用
  const kit = fm => `<p class="kitline"><span></span><button class="btn sm" type="button" data-kit>修改</button></p><div class="kit">
    <label class="fd k2">靜電計<select data-f="meter" id="${fm}-meter"></select><small data-k="meter"></small></label>
    <label class="fd k2">游離腔<select data-f="chamber" id="${fm}-chamber"></select><small data-k="chamber"></small></label>
    <label class="fd">溫度 °C<input data-f="T" id="${fm}-T" data-n inputmode="decimal" autocomplete="off" placeholder=" "><small class="bad" data-tip="T"></small></label>
    <label class="fd">氣壓<span class="pair"><input data-f="P" id="${fm}-P" data-n inputmode="decimal" autocomplete="off" placeholder=" " aria-label="氣壓"><select data-f="Pu" id="${fm}-Pu" aria-label="氣壓單位"><option>mmHg</option><option>hPa</option></select></span><small class="bad" data-tip="P"></small></label>
    <div class="fd"><span>C<sub>tp</sub></span><output class="ctp" data-o="ctp"></output></div></div>`;

  const NICK = { 80261: '舊', 82638: '新' }, nick = sn => (NICK[sn] ? NICK[sn] + ' ' : '');   // 兩台靜電計的叫法
  function fillSel(el, kind, cur, m1) {
    const m = new Map(); cals().filter(c => c.kind === kind).forEach(c => m.set(c.sn, c.model));
    if (cur && !m.has(cur)) m.set(cur, '');
    const want = ['<option value="">請選擇</option>', ...[...m].sort().map(([s, t]) => `<option value="${esc(s)}"${gone(s, kind, m1) && s !== cur ? ' disabled' : ''}>${esc(NICK[s] ? `${NICK[s]} ${s}` : t ? t + ' ' + s : s)}${gone(s, kind, m1) ? '（送校中）' : ''}</option>`)].join('');
    if (el.dataset.html !== want) { el.innerHTML = want; el.dataset.html = want; }
    el.value = cur || '';
  }

  // 送校：org.out[序號] 是還在等哪幾種係數的報告；等到了才能再選
  const out1 = sn => (org().out || {})[sn] || [], qOf = (kind, m) => (kind === 'meter' ? 'pelec' : /^L2/.test(m) ? 'nk' : 'ndw');
  const gone = (sn, kind, m) => out1(sn).includes(qOf(kind, m));
  function setOut(sn, list) { const o = { ...org(), out: { ...(org().out || {}) } }; if (list.length) o.out[sn] = list; else delete o.out[sn]; Store.put('conf', 'org', o); }
  // 新報告預設的儀器在送校，就換成還能用的那一支；有好幾支就留白讓人選
  function usable1(sn, kind, m) {
    if (!sn || !gone(sn, kind, m)) return sn; const q = qOf(kind, m), l = [...new Set(cals().filter(c => c.q === q && !gone(c.sn, kind, m)).map(c => c.sn))];
    return l.length === 1 ? l[0] : '';
  }
  // 把計算結果寫回畫面；不重畫輸入格，打字不會被打斷
  function paint(rt, state, r, bad) {
    $$('[data-o]', rt).forEach(x => { x.textContent = r.o[x.dataset.o] ?? ''; const td = x.closest('td'); if (td) td.classList.toggle('bad', !!bad[x.dataset.o]); });
    $$('[data-tip]', rt).forEach(x => { x.textContent = r.tip[x.dataset.tip] || ''; });
    $$('[data-sk]', rt).forEach(x => { const h = Calc.base(Store.d.base[x.dataset.doc || 'L2'], x.dataset.sk, state.date); x.textContent = h ? skf(h.v) : ''; });
    $$('[data-b]', rt).forEach(x => { const [n, d] = BASES[x.dataset.doc][x.dataset.b], h = Calc.base(state === rep && isMo(rk) && x.dataset.doc === mk ? cx.base : Store.d.base[x.dataset.doc], x.dataset.b, state.date);
      x.textContent = h ? (d ? fix(num(h.v), L2.digit(x.dataset.b, h.v, d)) : h.v === '' ? '—' : /^add_/.test(x.dataset.b) ? skf(h.v) : h.v) : '—'; x.title = `${n}，按一下修改`; x.setAttribute('aria-label', `${n}，目前 ${x.textContent}，按一下修改`); });
    $$('[data-n]', rt).forEach(x => { const bd = x.value.trim() !== '' && !ok(num(x.value)); x.classList.toggle('err', bd); const td = x.closest('td'); if (td) td.classList.toggle('bad', !!bad[x.dataset.f]); });
    const me = r.info ? r.info.meter : r.meter, ck = r.info ? r.info.chamber : r.chamber;
    $$('[data-k]', rt).forEach(x => {
      const k = x.dataset.k, c = k === 'meter' ? me : ck;
      x.classList.toggle('bad', !!r.tip[k]);
      x.innerHTML = r.tip[k] ? esc(r.tip[k]) : !c ? '' : (k === 'meter' ? esc(`${fix(num(c.v), 4)}${c.rng ? `（${c.rng}）` : ''}，${ymd(c.date)}`) : `${c.q === 'nk' ? `${NG} ${esc(r.o.ngas || r.o.fac)}` : `${ND} ${fix(num(c.v), 3)}`}，${esc(ymd(c.date))}`);
    });
  }
  const ppl = k => org()[k] || org().people || [];      // insps 檢查人員、revs 覆核人員
  function fillPpl(el, k, cur) {
    const l = [...new Set([...ppl(k), ...(cur ? [cur] : [])])], h = '<option value="">空白</option>' + l.map(p => `<option>${esc(p)}</option>`).join('');
    if (el.dataset.html !== h) { el.innerHTML = h; el.dataset.html = h; } el.value = cur || '';
  }
  function load(rt, state) {                   // 把資料放進輸入格；正在打字的那格不動
    $$('[data-f]', rt).forEach(x => {
      const v = get(state, x.dataset.f);
      if (x.type === 'radio') x.checked = x.value === v;
      else if (x.tagName === 'SELECT' && (x.dataset.f === 'insp' || x.dataset.f === 'rev')) fillPpl(x, x.dataset.f + 's', v);
      else if (x.dataset.f === 'meter' || x.dataset.f === 'chamber') fillSel(x, x.dataset.f, v, state.m);
      else if (x !== document.activeElement) x.value = v ?? '';
    });
  }

  /* ================= 月報，L1、L2 共用 ================= */
  const R3 = [0, 1, 2];
  const reads = (F, src, es, n = '讀數') => R3.map(i => tr(`R${i + 1} <i>nC</i>`, es.map(e => inp(F, `${src}.${e}.${i}`, `${e} ${n} R${i + 1}`)))).join('');
  const outs = (h, k, es, c, u) => tr(h, es.map(e => out(k + e, u)), c);
  const bases = (h, k, es, doc) => tr(h, es.map(e => bas(k + e, doc)));
  // 電子 d80：超過 2% 才出現的加測列
  const extra = (F, EL, doc) => `<tbody id="x80"><tr class="seg"><th colspan="${EL.length + 1}"><b>加測</b><small>2 mm 內一正一負就合格</small></th></tr>${tr('Depth <i>mm</i>', EL.map(e => inp(F, `d80x.${e}.d`, `${e} 加測深度`)))}${doc === 'L2' ? outs('Add <i>mm</i>', 'x80.', EL) : ''}${tr('讀數 <i>nC</i>', EL.map(e => inp(F, `d80x.${e}.r`, `${e} 加測讀數`)))}${outs('ratio', 'dr2.', EL)}${outs('Error <i>%</i>', 'de2.', EL, 'res')}${tr('', EL.map(e => `<td class="note" data-tip="x.${e}"></td>`))}</tbody>`;
  const note = () => `<section class="pan"><h2><b>分析及評估</b><small>自動產生，也可以自己改</small><button class="btn sm" id="autonote" type="button">恢復自動文字</button></h2><textarea id="note" aria-label="分析及評估"></textarea></section>
    <section class="pan"><h2><b>全部項目</b><small>按一下就跳過去</small></h2><ul class="sum">${M.SEC.map(([s, a, t]) => `<li><button type="button" data-sec="${s}"><b>${a}</b><span>${t}</span>${st(s, 'span')}</button></li>`).join('')}</ul></section>`;
  const safe = sec.bind(null, 'a2', 'A2-2 / A2-3 安全連鎖', '功能正常');
  const safeBody = () => line('緊急關閉按鈕', yn('stop', [['Y', 'Yes'], ['N', 'No']])) + line('楔形濾器、電子錐連鎖裝置', yn('lock', [['Y', 'Yes'], ['N', 'No']]));
  const pick = (t, g = '') => `<button class="btn sm" type="button" data-choose="${g}">${t}</button>`;
  const pe = e => (/E$/.test(e) ? 'el' : 'pt');   // 光子淡藍底、電子淡橘底
  // 平坦性、對稱性：左右兩個表，每個都是 X、Y 各三欄
  const flatTbl = (F, doc, es, nm, a, b, ph = '') => tbl(`<thead><tr><th rowspan="2">Energy</th><th colspan="3">X (Cross-plan)</th><th colspan="3" class="gl">Y (In-plan)</th></tr><tr><th>ref</th><th>meas</th><th>error</th><th class="gl">ref</th><th>meas</th><th>error</th></tr></thead>`,
    '<tbody>' + es.map(e => tr(nm[e] || e, [[a, 0], [b, 1]].flatMap(([k, g]) => [(ph ? `<td class="par"><output data-o="phb.${e}.${k}"></output></td>` : bas(`${k}_${e}`, doc)).replace(/^<td( class="par)?/, g ? (m, c) => (c ? '<td class="par gl' : '<td class="gl"') : '$&'), inp(F, `${ph ? 'fsp' : 'fs'}.${e}.${k}`, `${ph}${nm[e] || e} ${k[0] === 'f' ? '平坦性' : '對稱性'} ${g ? 'Y' : 'X'} 實測`), out(`${ph ? 'phe' : 'fe'}.${e}.${k}`)]), pe(e))).join('') + '</tbody>', 58, '', 'oiooio');
  // 6FFF 的 3 cm、8 cm 是平坦性才分的兩個位置；對稱性看整個照野，只寫 6FFF
  const flats = (F, doc, es, nm) => `<div class="cols c2" data-s="a7">${pan(`<h3>平坦性</h3>${flatTbl(F, doc, es, nm, 'fx', 'fy')}`)}${pan(`<h3>對稱性</h3>${flatTbl(F, doc, es.filter(e => e !== '8FFF'), { ...nm, '6FFF': (nm['6FFF'] || '').replace('<small>3 cm</small>', '') }, 'sx', 'sy')}`)}</div>`;
  const angle = (F, f) => tbl(hd(ANG.map(a => a + '°')), '<tbody>' + tr('Gantry', ANG.map((a, i) => inp(F, `g.${i}`, `Gantry ${a} 度`))) + tr('Collimator', ANG.map((a, i) => f(a, i))) + '</tbody>', 84);
  const sizes = F => tbl(hd([...JAW, 'X', 'Y'], '照野'), '<tbody>' + FS.map(f => tr(`${f}×${f}`, [...JAW.map((j, i) => inp(F, `fsz.${f}.${i}`, `${f}×${f} ${j}`)), out(`fsz.${f}.X`), out(`fsz.${f}.Y`)])).join('') + '</tbody>', 56, '', 'iiiioo');

  function l2Html() {
    const { E, PH, EL } = L2, F = 'l2';
    const dose = (es, c) => bases('Depth <i>mm</i>', 'dep_', es) + bases('Add', 'add_', es) + reads(F, 'r', es) + outs('Average', 'avg.', es, 'sub') + bases(c, 'c_', es) + outs('Dose <i>cGy</i>', 'dose.', es) + outs('cGy / MU', 'mu.', es) + outs('Error <i>%</i>', 'err.', es, 'res') + outs('跟基準差 <i>%</i>', 'odd.', es, 'odr');
    const g2 = src => '<tbody>' + FS2.map(f => tr(`${f}×${f}`, [inp(F, `${src}.${f}.0`, `${f}×${f} X1`), inp(F, `${src}.${f}.1`, `${f}×${f} X2`), out(`${src}.${f}.X`)])).join('') + '</tbody>';
    const vn = VK.map(k => `G${k.slice(0, -2)} ${k.slice(-2)}`);
    return [
      `<section class="pan" data-s="kit" id="s-a1">${kit(F)}${klg()}</section><div class="cols c2">` +
      '<div data-down="seg">' + kc('b', card(hd(PH, 'X-ray'), 96, '', 2, 'A2-1 輸出劑量', 'SAD 100，FS 10×10，100 MU，±2%', dose(PH, 'Cλ'), 'a1|6X,10X')) +
        kc('g', card(hd(PH, 'X-ray'), 96, 'a5', 2, 'A2-5 光子 PDD', 'SAD 100，FS 10×10，±2%', outs('5 cm 平均<span class="sk" data-sk="add_6X"></span>', 'avg.', PH, 'k-b') + `<tr><th scope="row">Depth <i>mm</i></th><td colspan="2" class="say">150</td></tr><tr><th scope="row">Add</th><td colspan="2" class="say"><b>${L2.ADD15[0]}</b>${sk(`${Math.round(L2.ADD15[1].split('+').reduce((a, b) => a + parseFloat(b), 0) * 10)} mm`)}</td></tr>` + reads(F, 'p15', PH, '15 cm') + outs('Average', 'p15a.', PH, 'sub') + bases('L2 reference', 'pdd_', PH) + outs('ratio', 'pr.', PH) + outs('Error <i>%</i>', 'pe.', PH, 'res'), 'a5')) + '</div>' +
      '<div data-down="col">' + kc('a', card(hd(EL, 'Electron'), 96, '', 3, 'A2-4 輸出劑量', 'SSD 100，FS 10×10，100 MU，±2%', dose(EL, 'CE'), 'a1|6E,9E,12E')) +
        kc('p', card(hd(EL, 'Electron'), 96, 'a6', 3, 'A2-6 電子 PDD', 'd80，SSD 100，FS 10×10，±2% 或 ±2 mm', bases('Depth <i>mm</i>', 'd80_', EL) + tr('Add <i>mm</i>', EL.map(e => `<td class="mix"><output data-o="a80.${e}"></output>${bt('plate_' + e, 'L2')}</td>`)) + reads(F, 'd80', EL, 'd80') + outs('Average', 'da1.', EL, 'sub') + bases('L2 reference', 'r80_', EL) + outs('ratio', 'dr1.', EL) + outs('Error <i>%</i>', 'de1.', EL, 'res'), 'a6', extra(F, EL, 'L2'))) + '</div></div>',

      sec('a7', 'A2-7 ~ A2-10 平坦性、對稱性', 'SSD 100 cm，FS 20×20。電子 ±3%，光子平坦性 ±2%、對稱性 ±3%', '', 'bare', pick('讀 BeamAdjust PDF')) + flats(F, 'L2', E, { '6X': '6X<small>10 cm</small>', '10X': '10X<small>10 cm</small>', '6E': `6E<small>${out0('dep_6E')}</small>`, '9E': `9E<small>${out0('dep_9E')}</small>`, '12E': `12E<small>${out0('dep_12E')}</small>` }),

      '<div class="cols c2"><div>' + safe(safeBody()) + sec('a13', 'A2-13 十字交叉線', '直徑 2 mm 以內', line('Crosshair 旋轉直徑 mm', one(F, 'cross', '十字線旋轉直徑', '< 1.0', 0))) +
      sec('a11', 'A2-11 光照野與輻射照野', 'SAD 100，深度 5 cm，±2 mm', tbl(`<thead><tr><th rowspan="2">mm</th>${PH.map((e, i) => `<th colspan="3"${i ? ' class="gl"' : ''}>${e}</th>`).join('')}</tr><tr>${PH.map((e, i) => `<th${i ? ' class="gl"' : ''}>光照野</th><th>輻射</th><th>差</th>`).join('')}</tr></thead>`,
        '<tbody>' + JAW.map(j => tr(j, PH.flatMap((e, i) => [inp(F, `lf.${e}.L${j}`, `${e} 光照野 ${j}`).replace('<td>', i ? '<td class="gl">' : '<td>'), inp(F, `lf.${e}.R${j}`, `${e} 輻射照野 ${j}`), out(`ld.${e}.${j}`)]))).join('') + '</tbody>', 40, 'col', 'iioiio') + maxi('lfmax'), '', pick('讀光照野 PDF')) + '</div><div>' +
      sec('a14', 'A2-14 / A2-15 照野指示器、對稱性', '方格紙 mm，±2 mm 或 ±1%', sizes(F) + maxi('fsz.max')) +
      sec('a12', 'A2-12 角度指示器', '數位讀值，小於 0.5 度', angle(F, (a, i) => inp(F, `c.${i}`, `Collimator ${a} 度`))) + '</div></div>',

      '<div class="cols c2"><div>' + sec('a16', 'A2-16 遮檔器與多葉準直儀', '方格紙 mm，±2 mm', tbl(hd(['X1', 'X2', 'X'], '多葉準直儀'), g2('mlc'), 96) + maxi('mlc.max') + tbl(hd(['X1', 'X2', 'X'], '遮檔器'), g2('jaw'), 96) + maxi('jaw.max')) +
      sec('a18', 'A2-18 葉片位置', '方格紙 mm，1 mm 以下', line('Gantry 角度', yn('ga', ANG.map(a => [String(a), 'G' + a]))) + tbl(hd(['X1', 'X2', 'X'], '照野'), g2('leaf'), 96) + maxi('leaf.max')) + '</div><div>' +
      sec('a17', 'A2-17 葉片遷移速度', '走 25 cm，0.5 cm/sec 以下。填秒數或直接填實測', tbl(hd(vn), '<tbody>' + ['正向 初始', '正向 結束', '逆向 初始', '逆向 結束'].map((t, i) => tr(`${t} <i>s</i>`, VK.map((k, n) => inp(F, `v.${k}.t.${i}`, `${vn[n]} ${t}時間`)))).join('') +
        tr('實測 <i>cm/s</i>', VK.map((k, n) => inp(F, `v.${k}.v`, `${vn[n]} 實測速度`).replace('</td>', `<output data-o="vm.${k}"></output></td>`)), 'sub vm') + bases('參考', 'v_', VK) + outs('誤差', 've.', VK, 'res') + '</tbody>', 96, 'col')) + '</div></div>',
      note()
    ];
  }

  function l1Html() {
    const { E, PH, EL, FE, LF, LEAF, GA } = L1M, F = 'l1', D = 'L1', dep = (cells, cm) => tr('Depth <i>mm</i>', cells) + tr('疊 <i>cm</i>', cm);
    const top = es => reads(F, 'r', es) + outs('Average', 'avg.', es, 'sub') + outs('CF', 'cf.', es), tail = (es, t) => bases('Solid / Water', 'sw_', es, D) + outs(t + ' <i>cGy</i>', 'dose.', es) + outs('Error', 'err.', es, 'res') + outs('跟基準差 <i>%</i>', 'odd.', es, 'odr');
    const co = [['dd', '%dd(10)x', PH], ['i50', 'I<sub>50</sub> <i>cm</i>', EL], ['kecal', 'k<sub>ecal</sub>', EL], ['pgr', 'P<sub>Q,gr</sub>', EL], ['pion', 'P<sub>ion</sub>', E], ['ppol', 'P<sub>pol</sub>', E]];
    return [
      `<section class="pan" data-s="kit" id="s-a1">${kit(F)}${klg(fx ? 'bgapk' : 'bgap')}<ol class="how"><li>使用 solid water phantom，底下疊 10 cm</li><li>偏壓 300 V、100 MU、FS 10×10</li><li>Photon：D<sub>5cm</sub>（100 MU）= Reading × CF × meter corr. factor × C<sub>tp</sub> ÷ Solid to Water Factor ÷ TPR<br>Electron：D<sub>dmax</sub>（100 MU）= Reading × CF × meter corr. factor × C<sub>tp</sub> ÷ Solid to Water Factor ÷ PDD(d<sub>ref</sub>)</li></ol></section><div class="cols c2">` +
      '<div data-down="seg">' + kc('b', card(hd(PH, 'Photon'), 100, '', 3, 'A2-1 輸出劑量', 'SAD 100，FS 10×10，±2%', dep(PH.map(() => say('100')), PH.map(() => say('10'))) + top(PH) + bases('TPR(I5/I10)', 'tpr_', PH, D) + tail(PH, 'D5cm'), 'a1|6X,10X,6FFF')) +
        kc('g', card(hd(PH, 'Photon'), 100, 'a5', 3, 'A2-5 光子 PDD', 'TPR15/5，SAD 100，FS 10×10，±2%', dep(PH.map(() => say('50')), PH.map(() => say('5'))) + reads(F, 'i5', PH, '5 cm') + outs('Average', 'i5a.', PH, 'sub') + outs('10 cm 平均', 'avg.', PH, 'k-b') + bases('TPR(I15/I10)', 'ir_', PH, D) + bases('L1 reference', 'tref_', PH, D) + outs('Measure', 'tm.', PH) + outs('Error', 'te.', PH, 'res'), 'a5')) + '</div>' +
      '<div data-down="col">' + kc('a', card(hd(EL, 'Electron'), 100, '', 2, 'A2-4 輸出劑量', 'SSD 100，FS 15×15，±2%', dep(['13', '20'].map(say), ['1.3', '2'].map(say)) + top(EL) + tail(EL, 'Dmax'), 'a1|6E,9E')) +
        kc('p', card(hd(EL, 'Electron'), 100, 'a6', 2, 'A2-6 電子 PDD', 'd80，SSD 100，FS 15×15，±2% 或 ±2 mm', dep(EL.map(e => bas('d80_' + e, D)), EL.map(e => out('stk80.' + e))) + reads(F, 'd80', EL, 'd80') + outs('Average', 'da1.', EL, 'sub') + bases('reference', 'r80_', EL, D) + outs('ratio', 'dr1.', EL) + outs('Error <i>%</i>', 'de1.', EL, 'res'), 'a6', extra(F, EL, D),
        `<details><summary>CF 用到的係數（TG-51）</summary>${tbl(hd(E), '<tbody>' + co.map(([k, t, es]) => tr(t, E.map(e => (es.includes(e) ? bas(`${k}_${e}`, D) : say('NA'))))).join('') + '</tbody>', 76)}</details>`)) + '</div></div>',

      sec('a7', 'A2-7 ~ A2-10 平坦性、對稱性', 'SSD 100 cm，FS 20×20。電子 ±3%，光子平坦性 ±2%、對稱性 ±3%', `<p class="how">基準值 No phantom ${bt('flatdate', D)}（表單上紫色）</p>`, 'bare', fx ? pick('讀無假體 .mcc', 'np') : pick('讀 .mcc 或 BeamAdjust PDF')) + flats(F, D, FE, { '6X': '6X<small>10 cm</small>', '10X': '10X<small>10 cm</small>', '6FFF': '6FFF<small>3 cm</small>', '8FFF': '6FFF<small>8 cm</small>', '6E': '6E<small>1.3 cm</small>', '9E': '9E<small>2.0 cm</small>' }) + (fx ? phTbl() : ''),

      '<div class="cols c2"><div>' + safe(safeBody()) + sec('a13', 'A2-13 十字交叉線', '直徑 2 mm 以內', line('Crosshair 旋轉直徑小於 mm', one(F, 'cross', '十字線旋轉直徑', '0.5'))) +
      sec('a11', 'A2-11 光照野與輻射照野', 'SAD 100，深度 5 cm，FS 10×10，±2 mm', tbl(hd(['X <i>cm</i>', 'Y <i>cm</i>'], 'Energy'), '<tbody>' + LF.map(e => tr(e, ['X', 'Y'].map(k => inp(F, `lf.${e}.${k}`, `${e} 輻射照野 ${k}`)))).join('') + '</tbody>', 64) + '<p class="tip" data-tip="lf"></p>' + line('最大誤差 mm', one(F, 'lfm', '最大誤差')), '', pick('讀光照野 PDF')) + '</div><div>' +
      sec('a14', 'A2-14 / A2-15 照野指示器、對稱性', '方格紙 mm，±2 mm 或 ±1%', sizes(F)) +
      sec('a12', 'A2-12 角度指示器', '水平儀上的數值，小於 0.5 度', angle(F, (a, i) => (i === 2 ? txt(F, `c.${i}`, 'Collimator 180 度', 'x') : inp(F, `c.${i}`, `Collimator ${a} 度`)))) + '</div></div>',

      '<div class="cols c2"><div>' + sec('a18', 'A3-18 葉片位置', '方格紙 mm，1 mm 以下', tbl('', '<tbody>' + LEAF.map((t, i) => tr(t, [txt(F, `leaf.${i}`, t, '< 1')])).join('') + '</tbody>', 150)) + '</div><div>' +
      sec('a17', 'A2-17 葉片遷移速度', '0.5 cm/sec 以下', '<p class="how">Services → plan → file open → TDS → QA7117 → MLC speed，dose rate 要改成 600，MU = 112</p>' + tbl(hd(GA.map(g => 'G' + g)), '<tbody>' + tr('量測劑量率', GA.map(g => inp(F, `dr.${g}`, `G${g} 量測劑量率`))) + outs('實測 <i>cm/s</i>', 'v.', GA, 'sub') + tr('參考', GA.map(() => bas('mlcref', D))) + outs('差異', 'vd.', GA, 'res') + '</tbody>', 100, 'col')) + '</div></div>',
      note()
    ];
  }

  function l1yHtml() {
    const { PH, EL, FS, CONE, MU, ISO, AX } = L1Y, F = 'l1y', D = 'L1Y', b = k => bas(k, D), dash = say('');
    const fac = (es, ks, z, src, pre) => `<div class="cols c${es.length}">${es.map(e => pan(tbl(hd(['讀數 <i>nC</i>', 'Ratio', 'Reference', 'Error <i>%</i>'], e), '<tbody>' + tr(z.t, [inp(F, `${z.f}.${e}`, `${e} ${z.t} 讀數`), say('1'), dash, dash], 'sub') + ks.map(k => tr(`${k}*${k}`, [inp(F, `${src}.${e}.${k}`, `${e} ${k}*${k} 讀數`), out(`${src}r.${e}.${k}`), b(`${pre}_${e}_${k}`), out(`${src}e.${e}.${k}`)])).join('') + '</tbody>', 60))).join('')}</div>`;
    return [
      sec('y0', '儀器與溫壓', '同一天有 L1 月報就自動帶進來', kit(F) + klg('ga')) + '<div class="cols c2">' +
      sec('y1', 'A3-19 ~ A3-21 輻射旋轉中心', '直徑 mm', tbl(hd(['直徑', '容許值']), '<tbody>' + ISO.map(([k, t, lim]) => tr(t.replace('輻射旋轉中心', ''), [txt(F, 'iso.' + k, t, `<${lim}.0`), say(`${lim} 以下`)])).join('') + '</tbody>', 130)) +
      sec('y2', 'A3-22 / A3-30 安全', '功能正常', line('區域監測器', yn('area', [['Y', '正常'], ['N', '不正常']])) + line('安全連鎖（門、緊急停止、臨時中斷）', yn('lock', [['Y', '正常'], ['N', '不正常']]))) + '</div>' +
      sec('y3', 'A3-23 治療床位移', 'cm，差 2 mm 以下。填起點和移動後的讀值，VRT 負號是床往下', '', 'bare', '<span class="mx">最大誤差 <b><output data-o="cmax"></output> mm</b></span>') +
      `<div class="cols c3">${Object.keys(AX).map(a => pan(tbl(hd(['讀值', '差'], a), '<tbody>' + tr('起點', [inp(F, `ct.${a}.o`, `${a} 起點`), dash], 'sub') + AX[a].map((v, i) => tr(`移 ${v > 0 ? '+' : ''}${v}`, [inp(F, `ct.${a}.v.${i}`, `${a} 移動 ${v} cm 後的讀值`), out(`cd.${a}.${i}`)])).join('') + '</tbody>', 70))).join('')}</div>`,

      sec('y4', 'A3-24 光子照野因子', 'SAD 100 cm，深度 5 cm，100 MU，2% 以下', '', 'bare') + kc('g', fac(PH, FS, { t: '10*10', f: 's0' }, 's', 'sf')) +
      sec('y5', 'A3-25 電子錐因子', 'SSD 100 cm，dmax（6E 疊 13 mm、9E 疊 20 mm），100 MU，2% 以下', '', 'bare') + kc('a', fac(EL, CONE, { t: '15*15', f: 'k0' }, 'k', 'kf')),

      `<section class="pan" id="s-tank"><h2><b>水箱檔</b><small>電子：PDI 先 shift −1.2 mm，再轉 PDD</small>${pick('讀水箱 .mcc')}</h2><div id="tank"></div></section>` + sec('y6', 'A3-26 光子、電子深度劑量比', 'SSD 100，FS 10*10，2% 以下', '', 'bare') + `<div class="cols c2">${pan(tbl(hd(PH, 'Photon'), '<tbody>' + tr('Quality I', PH.map(e => inp(F, 'q.' + e, `${e} Quality I`))) + bases('Reference', 'q_', PH, D) + outs('Error <i>%</i>', 'qe.', PH, 'res') + '</tbody>', 100, 'col') + '<p class="tip" data-tip="q"></p><p class="how">看 D100 的值。chamber 不 shift，軟體 EPOM 選 Manual（不移）。</p>')}${pan(tbl(hd(EL, 'Electron'), '<tbody>' + tr('R80 <i>mm</i>', EL.map(e => inp(F, 'r80.' + e, `${e} R80`))) + tr('R80 處 % 數', EL.map(e => inp(F, 'rp.' + e, `${e} R80 處 % 數`))) + bases('Reference', 'rp_', EL, D) + outs('Error <i>%</i>', 're.', EL, 'res') + '</tbody>', 100, 'col') + '<p class="how">看 R80 處的劑量百分比，15 Cone。chamber 不 shift，分析軟體 shift −1.2 mm 後，再由軟體把 PDI 轉成 PDD。</p>')}</div><p class="how">A3-27（tray）、A3-28（wedge）不使用，PDF 照原稿印「不執行測量」。</p><section class="pan"><h2><b>重做深度劑量基準</b><small>按「完成存檔」才會換，從下一次年度開始用</small></h2><div id="ynb"></div></section><section class="pan"><div class="line"><span>水箱撤掉後重測 2D array，填當天的月報。月報的基準也在那裡換</span><button class="btn sm" data-next="" type="button">填當天的月報</button></div></section>`,

      sec('y7', 'A3-29 監測游離腔線性', '深度 5 cm，FS 10×10，以 100 MU 為基準，2% 以下', '', 'bare') + `<div class="cols k-g c3">${PH.map(e => pan(tbl(hd(['讀數 <i>nC</i>', 'Ratio', 'Error <i>%</i>'], e), '<tbody>' + MU.map((m, i) => tr(`${m} MU`, [inp(F, `lin.${e}.${i}`, `${e} ${m} MU 讀數`), out(`mr3.${e}.${i}`), out(`me2.${e}.${i}`)])).join('') + '</tbody>', 70))).join('')}</div>` +
      sec('y8', 'A3-31 葉片穿透率', 'SAD 100 cm，深度 5 cm，底下疊 5 cm，FS 10×10，500 MU，參考值 +0.5% 以下', '<p class="how">把 couch 值刪掉，直接 preview、prepare 就可以打，記得改能量。open 的檔案沒有設定 MLC，要把 MLC retract。檔案位置：I槽/TDS/QA_7117/X06_HDmlc.dcm</p>', 'bare') +
      `<div class="cols k-g c3">${PH.map(e => pan(tbl(hd(['讀數 <i>nC</i>', '穿透率', 'Reference', 'Error'], e), '<tbody>' + tr('Open', [inp(F, `tr.${e}.o`, `${e} Open 讀數`), dash, dash, dash], 'sub') + ['a', 'b'].map(k => tr(k.toUpperCase(), [inp(F, `tr.${e}.${k}`, `${e} ${k.toUpperCase()} 讀數`), out(`tr${k}.${e}`), b(`t${k}_${e}`), out(`e${k}.${e}`)])).join('') + '</tbody>', 52))).join('')}</div>` +
      sec('y9', 'A3-32 葉片位置再現性', '方格紙，1 mm 以下', line('Repeatability mm', one(F, 'rep', '葉片位置再現性', '< 1', 0))),
      note()
    ];
  }

  const l2yHtml = () => L2YView.html({ sec, kit, klg, kc, tbl, hd, tr, txt, inp, one, out, say, bas, bases, outs, pan, line, yn, pick, note });

  function paginate() {
    const T = M.TABS, h = { L1: l1Html, L2: l2Html, L1Y: l1yHtml, L2Y: l2yHtml }[mk](); if (fx) h.splice(0, h.length, fixHtml(), ...h.slice(0, 4), cmpHtml());
    h[pageOf('tune')] += tuneHtml(); if (isMo(rk)) h[1] += nbHtml();
    steps.innerHTML = T.map(([t], i) => `<button type="button" role="tab" id="tab-${i}" data-tab="${i}" aria-controls="pg-${i}"><b>${t}</b><b class="sh">${T[i][2]}</b><span></span></button>`).join('');
    h.push('<div id="hist"></div>'); const sum = T.length - 2;   // 最後一頁是歷次，前一頁是總評
    $('#form').innerHTML = h.map((x, i) => `<div class="pg" id="pg-${i}" role="tabpanel" aria-labelledby="tab-${i}">${carry()[i] ? `<p class="lastmsg" data-lm="${i}"></p>` : ''}${x}<div class="turn"${i > sum ? ' hidden' : ''}>${carry()[i] ? `<button class="btn cf" type="button" data-carry="${i}"></button>` : ''}${i ? `<button class="btn" type="button" data-tab="${i - 1}">上一頁</button>` : ''}${i < sum ? `<button class="btn" type="button" data-tab="${i + 1}">下一頁：${T[i + 1][0]}</button>` : `<button class="btn" data-save="draft" type="button">暫存</button><button class="btn" data-save="fin" type="button">完成存檔</button>${fx ? '' : '<button class="btn" data-pdf="mo" type="button">產生 PDF</button>'}`}</div></div>`).join('');
  }
  function turn(i, top) {
    if (fx) { const d = i > pg ? 1 : -1; while (i > 0 && i < M.TABS.length - 1 && $('#tab-' + i).hidden) i += d; }      // 沒勾的項目，那一頁跳過
    pg = Math.max(0, Math.min(i, M.TABS.length - 1));
    $$('.pg').forEach((d, k) => { d.hidden = k !== pg; });
    $$('[role=tab]', steps).forEach((b, k) => { b.setAttribute('aria-selected', k === pg); b.tabIndex = k === pg ? 0 : -1; if (k === pg) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
    if (M.TABS[pg][0] === '歷次') paintHist();
    foldKit(true);
    if (top && steps.getBoundingClientRect().top < 1) $('#form').scrollIntoView({ block: 'start' });
  }
  const pageOf = k => (k === 'tune' ? (isY(mk) ? 2 : 0) : M.TABS.findIndex(t => t[1].includes(k)));
  /* ---------- 按「還有幾格」跳到沒填的格子 ---------- */
  let spot = null;                             // 上一個停的格子，再按就找它後面的
  const flow = (a, b) => {                     // 畫面上的先後：先看表，表裡面照填寫的方向
    if (a === b) return 0; const s = a.closest('table') || a, t = b.closest('table') || b; if (s !== t) return s.compareDocumentPosition(t) & 4 ? -1 : 1;
    const p = x => [x.closest('td').cellIndex, x.closest('tr').rowIndex], [ac, ar] = p(a), [bc, br] = p(b); return a.closest('[data-down]') ? ac - bc || ar - br : ar - br || ac - bc;
  };
  function hop(ids, es) {
    const l = [...new Set(ids.flatMap(s => vm.need[s].filter(p => !es || es.includes(p.split('.')[1]))))].map(gapAt).filter(Boolean).sort(flow);
    if (!l.length) {                           // 不是缺格子，是有事要處理：到那一段
      const s = ids.find(k => vm.st[k] === 'part'); if (!s) return; turn(pageOf(s)); const a = es ? $('#s-a1') : s === 'a6' && $('#x80') || $('#s-' + s); if (a) a.scrollIntoView({ block: s === 'a6' ? 'center' : 'start' }); return;
    }
    const x = (spot && spot.offsetParent && l.find(y => flow(spot, y) < 0)) || l[0], g = x.closest('.pg'); spot = x;
    if (g) turn(+g.id.slice(3)); else if (x.closest('#meta')) { $('#meta').classList.add('open'); $('#who').setAttribute('aria-expanded', true); }
    const k = x.closest('.shut'); if (k) k.classList.remove('shut');
    x.scrollIntoView({ block: 'center' }); x.focus({ preventScroll: true });
  }
  function gapAt(p) {                          // 有人直接填實測的話，下一欄也停在實測那格
    const v = /^v\.(\w+)\.t\./.exec(p); if (v && mk === 'L2' && VK.some(k => !bare(rep.v[k].v)) && rep.v[v[1]].t.every(bare)) p = `v.${v[1]}.v`;
    return $(`#v-month [data-f="${p}"]`);
  }
  // 年度品保：同一天的月報量過的值，自動帶進空格
  function pullMonth() {
    if (fx) return pullCal(); if (!isY(mk) || rep.fin) return; const m = Object.values(Store.d.reports).filter(x => x.m === mac() && x.date === rep.date && !x.ext).sort((a, b) => (b.at || 0) - (a.at || 0))[0], n = m ? M.pull(rep, merge(MODS[mac()].blank('', ''), m)) : 0;
    $('#pullmsg').textContent = n ? `已從 ${ymd(rep.date)} 的 ${mac()} 月報帶入 ${n} 格：儀器、溫壓、${mk === 'L1Y' ? '10*10 和 15*15 讀數' : 'A3-31 的 Open 讀數'}。` : ''; if (n) { load($('#v-month'), rep); touch(true); }
  }

  // 年度校驗後檢測：同一天的月報量過的劑量和平坦對稱，帶進空格；月報不動，每一項都先是「只比較」
  let pulled = {};
  function pullCal() {
    const say = t => { $('#pullmsg').textContent = t; }, d = rep.date, nm = `${mk} 月報`;
    if (rep.kind !== 'cal') { const l = Object.keys(pulled).filter(f => get(rep, f) === pulled[f]); if (l.length) { l.forEach(f => set(rep, f, '')); load($('#v-month'), rep); } pulled = {}; delete rep.mo; return say(''); }
    const s = rep.fin ? null : Object.values(Store.d.reports).filter(x => x.m === mk && x.date === d && !x.ext).sort((a, b) => (b.at || 0) - (a.at || 0))[0];
    if (!s) return say(rep.mo === d ? `劑量和平坦對稱是從 ${ymd(d)} 的 ${nm}帶入的，月報沒有動。` : rep.fin || !d ? '' : `${ymd(d)} 沒有 ${nm}，數字要自己填。`);
    const m = merge(MODS[mk].blank('', ''), JSON.parse(JSON.stringify(s))), five = mk === 'L1' ? 'i5' : 'p15', lf = o => (o && typeof o === 'object' ? Object.keys(o).flatMap(k => lf(o[k]).map(p => (p ? `${k}.${p}` : k))) : ['']);
    const fs = k => lf(m[k]).map(p => `${k}.${p}`), has = k => fs(k).some(f => !bare(get(m, f))), own = fs('r').some(f => !bare(get(rep, f))); let n = 0;
    const put = f => { const v = get(m, f); if (!bare(v) && bare(get(rep, f))) { set(rep, f, v); pulled[f] = v; n++; } };
    // 讀數整組用月報的，儀器、溫壓就要跟月報一樣；自己已經有讀數就只補空格
    if (!own && has('r')) { ['meter', 'chamber', 'T', 'P', 'Pu'].forEach(k => { if (!bare(m[k])) { if (rep[k] !== m[k]) n++; rep[k] = m[k]; } }); if (m.nd !== undefined) rep.nd = m.nd; } else ['meter', 'chamber', 'T', 'P'].forEach(put);
    ['r', five, 'd80', 'd80x', 'fs'].forEach(k => fs(k).forEach(put));
    if (n) { [['a1', 'r'], ['a5', five], ['a6', 'd80'], ['a7', 'fs']].forEach(([a, k]) => { if (has(k)) rep.sel[a] = 1; }); rep.mo = d; load($('#v-month'), rep); touch(true); }
    say(n || rep.mo === d ? `劑量和平坦對稱是從 ${ymd(d)} 的 ${nm}帶入的，月報沒有動。要換基準的，到「比較與基準」勾。` : '');
  }

  /* ---------- 帶上次、量兩次 ---------- */
  // 只有這些格子帶上次：方格紙、角度、十字線。沒按確認前只是灰字，不算這次的值
  const four = p => [0, 1, 2, 3].map(i => `${p}.${i}`), two = p => FS2.flatMap(f => [`${p}.${f}.0`, `${p}.${f}.1`]);
  const CARRY = { L2: { 2: ['cross', ...four('g'), ...four('c'), ...FS.flatMap(f => four('fsz.' + f))], 3: [...two('mlc'), ...two('jaw'), ...two('leaf')] }, L1: { 2: ['cross', ...four('g'), ...four('c'), ...FS.flatMap(f => four('fsz.' + f))], 3: four('leaf') } };
  const carry = () => CARRY[rk] || {}, bare = v => String(v ?? '').trim() === '';
  const nbCount = r => Repair.mine(Store.d.base[macOf(r.m)], r.id).filter(k => k !== 'flatdate').length;      // 換了幾個基準，不算日期那一格
  const mine = () => Object.values(Store.d.reports).filter(x => x.m === rk && x.date && !x.ext), prevRep = () => mine().filter(x => x.id !== rep.id && x.date < (rep.date || '9999')).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.at || 0) - (a.at || 0)))[0];
  function fresh() {                           // 新報告：儀器、人員照上次，連鎖預設通過
    const r = M.blank(rk + '-' + Date.now().toString(36), today()); r.draft = 1; rep = r; const p = fx ? Object.values(Store.d.reports).filter(x => (x.m === mk || x.m === rk) && x.date && !x.ext).sort((a, b) => (a.date < b.date ? 1 : -1))[0] : prevRep();
    if (p) (isY(mk) ? ['insp', 'rev'] : ['meter', 'chamber', 'insp', 'rev', 'ga']).forEach(k => { if (k in r && !bare(p[k])) r[k] = p[k]; });
    if (mk === 'L1') r.chamber = '1139';     // L1 固定用這一支，送校時再自己改
    ['meter', 'chamber'].forEach(k => { r[k] = usable1(r[k], k, mk); });
    if (mk === 'L1Y') L1Y.EL.forEach(e => { const v = r80Ref(r)[e]; if (ok(v)) r.r80[e] = fix(v, 2); });
    if ('stop' in r) r.stop = 'Y'; r.lock = 'Y'; return r;
  }
  function hints() {
    const p = prevRep();
    Object.keys(carry()).forEach(i => {
      let n = 0; carry()[i].forEach(f => { const x = $(`#${id(mk.toLowerCase(), f)}`), v = p ? get(p, f) : ''; if (!x) return; if (!('ph' in x.dataset)) x.dataset.ph = x.placeholder; x.placeholder = bare(v) ? x.dataset.ph : v; x.classList.toggle('last', !bare(v)); if (!bare(v) && bare(get(rep, f))) n++; });
      const b = $(`[data-carry="${i}"]`), un = undo && undo.i === +i; b.hidden = !n && !un; b.textContent = n ? '其餘跟上次一樣' : '復原剛剛帶入的'; b.classList.toggle('go', !!n);
      $(`[data-lm="${i}"]`).textContent = n ? `灰字是 ${ymd(p.date)} 的數字，有變的直接改，最後按「其餘跟上次一樣」。` : '';
    });
  }
  // X、Y 總寬是兩邊相加；還沒確認的灰字也先加給你看，一樣是灰的
  function sums() {
    const F = mk.toLowerCase(), a = isY(mk) ? [] : [...FS.flatMap(f => [[`fsz.${f}`, 0, 1, 'X'], [`fsz.${f}`, 2, 3, 'Y']]), ...(mk === 'L2' ? ['mlc', 'jaw', 'leaf'].flatMap(k => FS2.map(f => [`${k}.${f}`, 0, 1, 'X'])) : [])];
    a.forEach(([p, i, j, n]) => {
      const o = $(`#form [data-o="${p}.${n}"]`), c = [i, j].map(k => $(`#${id(F, `${p}.${k}`)}`)), v = c.map(x => num(x.value.trim() || (x.classList.contains('last') ? x.placeholder : ''))), g = c.some(x => !x.value.trim());
      if (g) o.textContent = fix(v[0] + v[1], 1); o.classList.toggle('ghost', g);
    });
  }
  // L2 年度：同一個擺位的讀數空著時，用灰字先放 A3-25 的 10*10，計算也用它
  function follow() { Object.entries(M.SAME || {}).forEach(([f, z]) => { const x = $(`#${id(mk.toLowerCase(), f)}`), v = get(rep, z); if (x) { x.placeholder = bare(v) ? ' ' : v; x.classList.toggle('last', !bare(v)); } }); }
  // 可以填、也可以自己算的格子：L1 光照野最大誤差、L2 葉片速度
  function either() {
    const F = mk.toLowerCase(), m = $(`#${F}-lfm`), full = v => !bare(v);
    if (m) { const v = bare(rep.lfm) ? vm.o.lfmax : ''; m.placeholder = v || ' '; m.classList.toggle('auto', !!v); m.classList.toggle('over', !!v && !!vm.bad.lfm); }
    if (mk === 'L2') VK.forEach(k => {      // 秒數一填就以秒數為準，填到一半時直接填的實測變灰；沒填秒數才用實測
      const x = $(`#${F}-v-${k}-v`), n = rep.v[k].t.filter(full).length, own = full(rep.v[k].v);
      x.closest('td').classList.toggle('byt', n === 4); x.classList.toggle('same', n > 0); x.classList.toggle('last', !own);
      [0, 1, 2, 3].forEach(i => $(`#${F}-v-${k}-t-${i}`).classList.toggle('last', own && !n));
    });
  }
  function keepLast(i) {
    const p = prevRep();
    if (undo && undo.i === i && !carry()[i].some(f => bare(get(rep, f)) && p && !bare(get(p, f)))) { undo.l.forEach(f => set(rep, f, '')); undo = null; }
    else if (p) { const l = carry()[i].filter(f => bare(get(rep, f)) && !bare(get(p, f))); l.forEach(f => set(rep, f, get(p, f))); undo = { i, l }; }
    load($('#v-month'), rep); touch();
  }
  // 三次讀數：填一格，後面還空著的就先沿用；真的不一樣再點進去改
  const R3P = /^((?:r|p15|i5|d80)\.\w+|beams\.\d+\.r)\.([012])$/;
  function third(o, f, h) {
    const m = f.match(R3P); if (!m) return;
    const s = o.same || (o.same = {}), a = get(o, m[1]), i = +m[2]; delete s[f];
    for (let j = i + 1; j < 3; j++) { const k = `${m[1]}.${j}`; if (!bare(a[j]) && !s[k]) break; a[j] = a[i]; if (bare(a[i])) delete s[k]; else s[k] = 1; const x = h.querySelector(`[data-f="${k}"]`); if (x) x.value = a[j]; }
    marks(h, o);
  }
  const marks = (h, o) => $$('[data-f]', h).forEach(x => { if (R3P.test(x.dataset.f)) x.classList.toggle('same', !!(o.same || {})[x.dataset.f]); });
  function newRep() {                          // 同一個月（年度是同一年）已經有報告，先問
    const o = twin(rk, today()); if (!o) return openRep(); askTwin(o, () => openRep(o.id), () => openRep());
  }
  // 同一種報告、同一個月（年度是同一年）的另一份；維修後檢測一個月可以好幾次，不算
  function twin(m, date, not) { const n = isY(m) ? 4 : 7; return !['L1', 'L2', 'L1Y', 'L2Y'].includes(m) || !date ? undefined : Object.values(Store.d.reports).filter(x => x.m === m && !x.ext && x.id !== not && (x.date || '').slice(0, n) === date.slice(0, n)).sort((a, b) => (a.date < b.date ? 1 : -1))[0]; }
  function askTwin(o, old, neu) {
    const f = ask(`<h2>${isY(o.m) ? '今年' : o.date.slice(0, 7) === today().slice(0, 7) ? '這個月' : `${+o.date.slice(5, 7)} 月`}已經有一份了</h2><p>${esc(ymd(o.date))} 的 ${NAME[o.m]}。要開那一份，還是另外開新的？</p><div class="row"><button class="btn" type="button" data-no>取消</button><button class="btn" type="button" id="rnew2">另外開新的</button><button class="btn main">開那一份</button></div>`, () => { setTimeout(old); });
    f.querySelector('#rnew2').onclick = () => { dlg.close(); neu(); };
  }
  let dateWas = '', told = '';                 // 打開時的日期；同一份只問一次
  function askDate(d) {                        // 日期改到已經有報告的月份
    const n = isY(mk) ? 4 : 7, o = twin(rk, d, rep.id); if (!o || d.slice(0, n) === dateWas.slice(0, n) || told === rep.id + o.id || dlg.open) return; told = rep.id + o.id;
    ask(`<h2>${n === 4 ? `${d.slice(0, 4)} 年` : `${d.slice(0, 4)} 年 ${+d.slice(5, 7)} 月`}已經有一份了</h2><p>${esc(ymd(o.date))} 的 ${NAME[rk]}。要開那一份，還是這份照樣用這個日期？${Store.d.reports[rep.id] || changed ? '現在這份會留著，不要的話再自己刪。' : ''}</p>${acts('開那一份', '照樣用這個日期')}`, () => { setTimeout(() => { saveNow(); openRep(o.id); }); });
  }

  /* ---------- 歷次 ---------- */
  const pn = v => { const s = String(v ?? '').replace('%', '').trim(); return s === '' ? NaN : Number(s); };
  const worst = a => { const l = a.filter(ok); return l.length ? Math.max(...l.map(Math.abs)) : NaN; };
  const off = (a, z) => worst(a.map((v, i) => num(v) - (Array.isArray(z) ? z[i] : z))), turnOff = a => worst(a.map((v, i) => ((num(v) - ANG[i] + 540) % 360) - 180));
  // 一列：[名稱, 取值, 小數位, 差多少標黃（容許值的一半）, 是否帶正負號, 基準值]
  function histRows() {
    const l = histAll(), tn = ['調機', markText]; if (!fx) { l[isY(mk) ? 2 : 0][1].unshift(tn); return l; }
    if (mk === 'L1') { const F = L1M.FE, n = e => ({ '6FFF': '6FFF 3 cm', '8FFF': '6FFF 8 cm' }[e] || e), f = (a, b, es) => es.flatMap(e => [[a, 'X'], [b, 'Y']].map(([k, x]) => [`${a[0] === 'f' ? n(e) : e} ${x}`, r => num(r.fsp[e][k]), 2, 1])); l.splice(5, 0, ['有假體 平坦性 %', f('fx', 'fy', F)], ['有假體 對稱性 %', f('sx', 'sy', F.filter(e => e !== '8FFF'))]); }
    return [['檢測', [['類型', r => Repair.KIND[r.kind]], ['原因', r => r.why], tn]], ...l];
  }
  function histAll() {
    const o = (k, t, d, w, s, b) => [t, (r, v) => pn(v.o[k]), d, w, s, b && ((r, v) => pn(v.o[b]))], tx = (t, f) => [t, f];
    const kitRows = [tx('游離腔', r => r.chamber), o(mac() === 'L2' ? 'ngas' : 'ndw', mac() === 'L2' ? 'Ngas' : 'ND,W', 3), tx('靜電計', r => r.meter), o('pelec', '靜電計係數', 4)];
    if (mk === 'L2Y') return L2YView.hist(o, tx, kitRows);
    if (mk === 'L1Y') {
      const { PH, EL, FS: F, CONE, MU, ISO } = L1Y;
      return [['A3-24 光子照野因子', PH.flatMap(e => F.map(k => o(`sr.${e}.${k}`, `${e} ${k}*${k}`, 3, .01, 0, `b.sf_${e}_${k}`)))], ['A3-25 電子錐因子', EL.flatMap(e => CONE.map(k => o(`kr.${e}.${k}`, `${e} ${k}*${k}`, 3, .01, 0, `b.kf_${e}_${k}`)))],
        ['A3-26 深度劑量', [...PH.map(e => o('q.' + e, `${e} Quality I`, 4, .01, 0, 'b.q_' + e)), ...EL.flatMap(e => [o('r80.' + e, `${e} R80 mm`, 2, 1), o('rp.' + e, `${e} R80 處 %`, 1, 1, 0, 'b.rp_' + e)])]],
        ['A3-31 葉片穿透率 %', PH.flatMap(e => ['a', 'b'].map(k => o(`tr${k}.${e}`, `${e} ${k.toUpperCase()}`, 2, .25, 0, `b.t${k}_${e}`)))], ['A3-29 線性 Ratio', PH.flatMap(e => MU.map((m, i) => o(`mr3.${e}.${i}`, `${e} ${m} MU`, 3, .01)).filter((_, i) => i !== 2))],
        ['機械', [...ISO.map(([k, t]) => tx(t.replace('輻射旋轉中心', '').replace(/^A3-\d+ /, '') + ' mm', r => String(r.iso[k]).replace(/mm/i, '').trim())), o('cmax', '治療床最大 mm', 1, 1), tx('葉片再現性 mm', r => String(r.rep).replace(/mm/i, '').trim())]], ['儀器', kitRows]];
    }
    const L = mk === 'L2', { PH, EL, E } = M, FE = L ? E : L1M.FE, nm = e => ({ '6FFF': L ? e : '6FFF 3 cm', '8FFF': '6FFF 8 cm' }[e] || e);
    const fl = (a, b, es) => es.flatMap(e => [[a, 'X'], [b, 'Y']].map(([k, x]) => [`${a[0] === 'f' ? nm(e) : e} ${x}`, r => num(r.fs[e][k]), 2, 1]));
    const slow = (r, v) => { const l = (L ? VK : L1M.GA).map(k => [pn(v.o[(L ? 'vm.' : 'v.') + k]), k]).filter(x => ok(x[0])).sort((a, b) => a[0] - b[0]); return l.length > 1 && l[0][0] < l[l.length - 1][0] ? (L ? `G${l[0][1].slice(0, -2)} ${l[0][1].slice(-2)}` : 'G' + l[0][1]) : ''; };
    const spd = L ? VK.map(k => o('vm.' + k, `G${k.slice(0, -2)} ${k.slice(-2)}`, 3, .25)) : L1M.GA.map(g => o('v.' + g, 'G' + g, 3, .25));
    return [['A2-1 / A2-4 輸出劑量誤差 %', E.map(e => o('err.' + e, e, 2, 1, 1))], ['A2-5 光子 PDD 誤差 %', PH.map(e => o((L ? 'pe.' : 'te.') + e, e, 2, 1, 1))], ['A2-6 電子 PDD 誤差 %', EL.map(e => o('de1.' + e, e, 2, 1, 1))],
      ['平坦性 %', fl('fx', 'fy', FE)], ['對稱性 %', fl('sx', 'sy', FE.filter(e => e !== '8FFF'))],
      ['機械，最大誤差', [[`光照野 mm`, (r, v) => Math.abs(pn(v.o.lfmax)), 2, 1], ['照野指示器 mm', r => worst(FS.map(f => off(r.fsz[f], f * 5))), 1, 1], ['Gantry °', r => turnOff(r.g), 2, .25], ['Collimator °', r => turnOff(r.c), 2, .25], tx('十字線 mm', r => r.cross)]],
      ['葉片速度 cm/s', [...spd, tx('最慢的', slow)]],
      ['葉片位置', L ? [['MLC', 'mlc'], ['遮檔器', 'jaw'], ['A2-18', 'leaf']].map(([t, k]) => [t + ' mm', r => worst(FS2.map(f => off(r[k][f], f * 5))), 1, k === 'leaf' ? .5 : 1]) : L1M.LEAF.map((t, i) => tx(t, r => String(r.leaf[i]).replace(/mm/i, '').trim()))], ['儀器', kitRows]];
  }
  function paintHist() {
    const box = $('#hist'), Y = isY(mk), cut = innerWidth < 820 ? 3 : Y ? 3 : 6;
    const old = mine().filter(x => x.id !== rep.id && x.date <= (rep.date || '9999')).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.at || 0) - (b.at || 0)));
    const all = [...old.map(x => merge(M.blank(x.id, ''), JSON.parse(JSON.stringify(x)))), rep], use = more ? all : all.slice(-cut), cols = use.map(r => [r, r === rep ? vm : M.run(r, ctxOf(r))]), lastC = cols.length > 1 ? cols[cols.length - 2] : null, me = cols[cols.length - 1];
    const show = (v, d, s) => (typeof v === 'number' ? (ok(v) ? (s && v > 0 ? '+' : '') + fix(v, d) : '') : esc(v ?? ''));
    const MK = new Map(cols.map(([r, v]) => [r, tmarks(r, v)])), cellT = r => { const t = tag1(MK.get(r)); return t ? `<span class="tg ${t[0]}">${t[1]}</span>` : ''; };
    const tb = ([t, all0]) => { const rows = all0.filter(x => x[0] !== '調機'), tn = rows.length < all0.length; return `<section class="pan"><h3>${t}</h3><div class="scroll"><table class="ht"><colgroup><col style="width:104px">${Y ? '<col>' : ''}${cols.map(() => '<col>').join('')}<col></colgroup><thead><tr><th></th>${Y ? '<th>基準值</th>' : ''}${cols.map(([r]) => (r === rep ? `<th class="now">這次<small>${esc(ymd(r.date).slice(2))}</small></th>` : `<th><button type="button" class="lk" data-open="${esc(r.id)}" title="開這份報告">${esc(ymd(r.date).slice(5))}<small>${esc(r.date.slice(0, 4))}</small></button></th>`)).join('')}<th>跟上次差</th></tr>${tn ? `<tr class="tnr0"><th><span class="sr">調機</span></th>${Y ? '<th></th>' : ''}${cols.map(([r]) => `<th>${cellT(r)}</th>`).join('')}<th></th></tr>` : ''}</thead><tbody>${rows.map(([n, f, d, w, s, b]) => {
      const a = cols.map(([r, v]) => f(r, v)), z = a[a.length - 1], y = a[a.length - 2], df = d !== undefined && ok(z) && ok(y) ? Number(fix(z, d)) - Number(fix(y, d)) : NaN;
      return `<tr><th scope="row">${n}</th>${b ? `<td class="par">${show(b(...me), d)}</td>` : Y ? '<td></td>' : ''}${a.map((v, i) => `<td${i === a.length - 1 ? ' class="now"' : ''}>${show(v, d, s)}</td>`).join('')}<td${w && Math.abs(Number(fix(df, d))) > w ? ' class="big"' : ''}>${ok(df) ? (Number(fix(df, d)) > 0 ? '+' : '') + fix(df, d) : ''}</td></tr>`; }).join('')}</tbody></table></div></section>`; };
    const some = f => cols.some(([r, v]) => { const x = f(r, v); return typeof x === 'number' ? ok(x) : !bare(x); });
    const G = fx ? histRows().map(([t, l]) => [t, l.filter(x => some(x[1]))]).filter(g => g[1].length) : histRows().map(([t, l]) => [t, l.filter(x => x[0] !== '調機' || some(x[1]))]), c = [[], []], ln = [0, 0]; G.forEach(g => { const i = innerWidth < 820 || ln[0] <= ln[1] ? 0 : 1; c[i].push(tb(g)); ln[i] += g[1].length + 3; });
    const fk = mk === 'L2' ? 'ngas' : 'ndw', f0 = lastC ? pn(lastC[1].o[fk]) : NaN, f1 = pn(vm.o[fk]), why = !Y && ok(f0) && ok(f1) && f0 !== f1 ? `<p class="warn">游離腔係數從 ${fix(f0, 3)} 換成 ${fix(f1, 3)}，光是這樣，輸出劑量誤差就會${f1 > f0 ? '增加' : '減少'}約 ${fix(Math.abs(f1 / f0 - 1) * 100, 1)}%。</p>` : '';
    box.innerHTML = why + tuneList(cols[0][0].date) + `<div class="row hh"><p class="grow">${lastC ? '黃底是跟上次差超過容許值的一半，只是提醒。按日期可以開那份報告，這一頁不會印。' : `目前只有這一份，之後的${Y ? '年度' : fx ? '檢測' : '月報'}會自動排在這裡比較。`}</p>${all.length > cut ? `<button class="btn sm" id="hmore" type="button">${more ? '只看最近幾次' : `看更早的 ${all.length - cut} 份`}</button>` : ''}</div><div class="cols c2"><div>${c[0].join('')}</div><div>${c[1].join('')}</div></div>`;
  }

  /* ================= 這次有調機 ================= */
  const TKEY = [[/^od_/, '輸出劑量'], [/^(?:tref|pdd)_/, '光子 PDD'], [/^r80_/, '電子 PDD'], [/^[fs][xy]_/, '平坦對稱'], [/^q_/, 'D100'], [/^r[pd]_/, 'R80']], VEND = '廠商工程師';
  const names = s => String(s || '').split(/[、,，\s]+/).filter(Boolean), insp1 = r => names(r.insp).join('、') || '沒寫';
  const doseIn = (r, v) => ({ err: Object.fromEntries(MODS[r.m].E.map(e => [e, pn(v.o['err.' + e])])), f: pn(v.o[/^L2/.test(r.m) ? 'ngas' : 'ndw']) });
  // 同一台、比這份早的量測（月報和維修後檢測），新的在前
  const before = r => { const k = r.m.slice(0, 2); return Object.values(Store.d.reports).filter(x => (x.m === k || x.m === k + 'R') && !x.ext && x.id !== r.id && x.date && x.date < (r.date || '9999')).sort((a, b) => (a.date < b.date ? 1 : -1)); };
  // 這份報告換掉的基準；直接改資料庫的沒有記是哪一份，只認日期剛好是這一天的
  function baseHit(r) {
    const D = (isMo(r.m) && Object.keys(nbOf(r)).length ? ctxOf(r).base : Store.d.base[macOf(r.m)]) || {}, s = new Set();
    Object.keys(D).forEach(k => { const t = TKEY.find(([x]) => x.test(k)); if (!t) return; const a = D[k].slice().sort((x, y) => (x.from < y.from ? -1 : 1)); a.forEach((x, i) => { const was = x.rid ? x.old : i ? a[i - 1].v : x.v; if ((x.rid ? x.rid === r.id : x.from === r.date) && (ok(num(x.v)) ? num(x.v) !== num(was) : String(x.v) !== String(was))) s.add(t[1]); }); });
    return [...s];
  }
  // 跟上一次量到的差超過 1%（已扣掉游離腔係數的影響）
  function jumps(r, v) {
    if (isY(r.m)) return []; const now = doseIn(r, v), l = before(r), got = new Map(), of = p => got.get(p) || got.set(p, doseIn(p, calc(p))).get(p);
    return MODS[r.m].E.map(e => { const p = ok(now.err[e]) && l.find(x => ok(of(x).err[e])), d = p ? Tune.jump(now, of(p), e) : NaN; return ok(d) && !tunedBetween(r, p) ? { e, d, p } : null; }).filter(Boolean);
  }
  const tunedBetween = (r, p) => Object.values(Store.d.reports).some(x => x.m === r.m.slice(0, 2) + 'Y' && !x.ext && x.date > p.date && x.date <= r.date && (Tune.on(x) || Tune.old(x)));   // 中間的年度已經記了調機
  const jumpText = (l, r) => [...new Set(l.map(x => x.p))].map(p => `${l.filter(x => x.p === p).map(x => `${x.e} ${x.d > 0 ? '高' : '低'} ${fix(Math.abs(x.d), 2)}%`).join('、')}（跟 ${ymd(p.date)} 比，那次檢查 ${insp1(p)}）`).join('；') + `，這次檢查 ${insp1(r)}`;
  function tmarks(r, v) {
    const m = { r, v, t: Tune.on(r), old: Tune.old(r), base: baseHit(r), mo: isY(r.m) ? [...new Set(moOf(r).filter(x => Repair.mine(Store.d.base[x.m], x.id).length).flatMap(baseHit))] : [], fc: null, ask: [] }, p = isY(r.m) ? null : before(r).map(x => [x, pn(calc(x).o[/^L2/.test(r.m) ? 'ngas' : 'ndw'])]).find(x => ok(x[1])), f = pn(v.o[/^L2/.test(r.m) ? 'ngas' : 'ndw']);
    if (p && ok(f) && f !== p[1]) m.fc = [p[1], f];
    if (!m.t && !m.old && !m.base.length && !(r.tune && r.tune.on === 'N')) m.ask = jumps(r, v); return m;
  }
  const tags = m => [(m.t || m.old || m.base.length) && (m.base.length || m.mo.length ? ['t2', '調機並換基準'] : ['t1', !m.t && m.old && m.old.ref ? '調機' : '調機，基準沒換']), m.fc && ['t3', '換係數'], m.ask.length && ['t4', '可能有調機']].filter(Boolean);
  // 歷次表格的年份下面只放一種：有調機就不寫換係數，細節看「調機紀錄」
  const tag1 = m => (m.base.length || m.mo.length ? ['t2', '調機<wbr>換基準'] : m.t || m.old ? ['t1', '調機'] : m.ask.length ? ['t4', '可能<wbr>有調機'] : m.fc ? ['t3', '換係數'] : null);
  const byOf = m => m.t && (m.r.tune.by || []).length > 0, engOf = m => !m.t && !!m.old && m.old.eng;            // 總評寫請工程師調的
  const whoOf = m => (m.t && (m.r.tune.by || []).length ? m.r.tune.by : engOf(m) ? ['工程師'] : names(m.r.insp).length ? names(m.r.insp) : ['沒寫']);
  // 換基準時跟舊的差多少（%）：一個能量一列。以前沒設過的寫「首次」
  const MV = [[/^fx_/, '平坦 X'], [/^fy_/, '平坦 Y'], [/^sx_/, '對稱 X'], [/^sy_/, '對稱 Y'], [/^od_/, '輸出劑量'], [/^(?:tref|pdd|r80)_/, 'PDD']];
  function moved(r) {
    if (isY(r.m)) return []; const D = (isMo(r.m) ? ctxOf(r).base : Store.d.base[macOf(r.m)]) || {}, E = MODS[r.m].FE || MODS[r.m].E, g = new Map();
    Object.keys(D).forEach(k => { const i = MV.findIndex(([x]) => x.test(k)), x = i < 0 ? null : D[k].find(y => y.src && y.rid === r.id); if (!x) return; const e = k.split('_')[1], a = num(x.old), b = num(x.v), d = i === 4 ? (b / a - 1) * 100 : (b - a) * (i === 5 ? 100 : 1); if (!g.has(e)) g.set(e, []); g.get(e)[i] = ok(d) ? Calc.sgn(d, 2) : '首次'; });
    return E.filter(e => g.has(e)).map(e => [e === '8FFF' ? '6FFF 8 cm' : e === '6FFF' && g.get(e)[0] ? '6FFF 3 cm' : e, g.get(e)]);
  }
  const movedText = l => l.map(([e, c]) => `${e} ${MV.map(([, t], i) => c[i] && `${t} ${c[i]}`).filter(Boolean).join('、')}`).join('；');
  function movedTbl(r) { const l = moved(r), on = MV.map((_, i) => i).filter(i => l.some(x => x[1][i])); return l.length ? `<div class="mv"><table class="cmp"><thead><tr><th>跟舊基準差 %</th>${on.map(i => `<th>${MV[i][1]}</th>`).join('')}</tr></thead><tbody>${l.map(([e, c]) => `<tr><th scope="row">${e}</th>${on.map(i => `<td>${c[i] || ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''; }
  function markSay(m, full1) {                        // 一次一句：誰、調了什麼、換了什麼
    const t = m.r.tune || {}, it = l => l.map(x => `${x.e}${Tune.KIND.find(k => k[0] === x.k)[2]}${Tune.full(x) ? ` ${Tune.say(m.r, x, 'a')} → ${Tune.say(m.r, x, 'b')}` : ''}`).join('、');
    return [m.t ? `${byOf(m) ? `${whoOf(m).join('、')} 調的` : `沒寫誰調的，檢查 ${insp1(m.r)}`}：${it(Tune.items(m.r, m.v.o)) || '能量沒寫'}${t.why ? `，${t.why}` : ''}` : m.old ? `${engOf(m) ? '工程師調的（總評寫的）' : `總評寫的，檢查 ${insp1(m.r)}`}：${[m.old.tank ? '架水箱重新調校' : '', it(m.old.items), ...m.old.loose.map(x => `${x.e.join('、')}${x.t ? '調' + x.t : '調機'}${x.e.length ? '' : '，能量沒寫'}`)].filter(Boolean).join('、')}${!m.base.length && m.old.ref ? '；總評有寫定為基準值，網站沒有換基準的紀錄' : ''}` : m.base.length ? `${isMo(m.r.m) && yearOf(m.r) ? '年度校驗當天，' : ''}檢查 ${insp1(m.r)}` : '',
      m.base.length ? `換了${m.base.join('、')}的基準` : '', m.mo.length ? `當天月報換了${m.mo.join('、')}的基準` : '', full1 && m.base.length ? (t => t && `跟舊基準差 % ${t}`)(movedText(moved(m.r))) : '', m.fc ? `游離腔係數 ${fix(m.fc[0], 3)} → ${fix(m.fc[1], 3)}` : '', m.ask.length ? `${jumpText(m.ask, m.r)}，沒有調機紀錄${m.fc ? '，也可能是換游離腔造成的' : ''}` : ''].filter(Boolean).join('；');
  }
  const markText = (r, v) => { const m = tmarks(r, v), t = tags(m); return t.length ? `${t.map(x => x[1]).join('、')}：${markSay(m, 1)}` : ''; };
  function tuneList(from) {                    // 歷次最上面：這段期間同一台的月報、年度、維修後檢測
    const k = mk.slice(0, 2), l = [...Object.values(Store.d.reports).filter(x => [k, k + 'R', k + 'Y'].includes(x.m) && x.id !== rep.id && !x.ext && x.date && x.date >= (from || '') && x.date <= (rep.date || '9999')), rep].sort((a, b) => (a.date < b.date ? 1 : -1)).map(r => (r === rep ? tmarks(rep, vm) : tmarks(full(r), calc(r)))).filter(m => tags(m).length);
    return l.length ? `<section class="pan"><h3>調機紀錄</h3><ul class="tnl">${l.map(m => `<li>${m.r === rep ? '<b>這次</b>' : `<button type="button" class="lk" data-go="${m.r.m}" data-id="${esc(m.r.id)}">${esc(ymd(m.r.date))}</button>`}<span>${titleOf(m.r)}</span><span>${tags(m).map(([c, t]) => `<b class="tn ${c}">${t}</b>`).join(' ')}</span><span>${esc(markSay(m))}</span>${m.base.length ? movedTbl(m.r) : ''}</li>`).join('')}</ul></section>` : '';
  }

  const tuneHtml = () => { const E = M.E, unit = (k, e) => (k !== 'en' ? (k === 'fs' ? '最大誤差' : '誤差') : mk === 'L2Y' ? (/E$/.test(e) ? 'R80 差' : 'D100 誤差') : mk === 'L1Y' ? (/E$/.test(e) ? 'R80 處誤差' : 'D100 誤差') : /E$/.test(e) ? '電子 PDD 誤差' : '光子 PDD 誤差');
    return `<section class="pan" id="s-tune"><h2><b>這次有調機</b><small id="tnsub"></small><span class="st">${yn('tune.on', [['N', '沒有'], ['Y', '有']])}</span></h2><div id="tnask" hidden><p class="warn"></p><div class="row"><button class="btn sm" type="button" data-tna="Y">有調機</button><button class="btn sm" type="button" data-tna="N">沒有調機</button></div></div>
      <div id="tnbox" hidden>${tbl(hd(E, '調了什麼'), '<tbody>' + Tune.KIND.map(([k, t]) => tr(t, E.map(e => `<td><label class="tnc"><input type="checkbox" data-tn="${k}.${e}" aria-label="${e} ${t}"></label></td>`))).join('') + '</tbody>', 112).replace('<table', '<table class="tnm"')}
      <div class="tng">${Tune.KIND.flatMap(([k, t, s]) => E.map(e => `<div class="tnv" data-tv="${k}.${e}" hidden><b>${e} ${s || t}</b><small>${unit(k, e)} ${Tune.unit({ m: mk }, k, e).trim()}</small><label>調前<input class="box" data-f="tune.v.${k}.${e}.a" id="tn-${k}-${e}-a" inputmode="decimal" autocomplete="off" placeholder=" "></label><label>調後<input class="box auto" data-f="tune.v.${k}.${e}.b" id="tn-${k}-${e}-b" inputmode="decimal" autocomplete="off" placeholder=" "></label></div>`)).join('')}</div>
      <p class="nbl"><span>誰調的：</span><span id="tnby"></span></p><label class="fd">原因<input data-f="tune.why" id="tn-why" autocomplete="off" placeholder="例如 劑量偏高，可以不填"></label><p class="tip" id="tnsay"></p></div></section>`; };
  const asking = () => !!rep.draft && !(rep.tune && rep.tune.on) && !Tune.old(rep) && !baseHit(rep).length && jumps(rep, vm).length > 0;
  function tuneWho() { const t = rep.tune; if (!t.by.length) t.by = names(rep.insp); }
  // 剛勾的時候，現在的誤差通常就是調前；如果已經比上次小，多半是調完重量過的，留給人填
  function tuneTick(p, on, ask) {
    const [k, e] = p.split('.'), x = Tune.open(rep, M.E).v[k][e]; x.on = on ? 1 : '';
    if (on && bare(x.a)) { const v = Tune.live(rep, vm.o, k, e), q = k === 'out' && before(rep).map(r => pn(calc(r).o['err.' + e])).find(ok); if (v !== '' && !(k === 'out' && ok(q) && Math.abs(num(v)) < Math.abs(q))) x.a = v; }
    if (!ask) { load($('#v-month'), rep); touch(); }
  }
  function paintTune() {
    const box = $('#s-tune'); if (!box) return; const yt = isMo(rk) && yearOf(rep); $('#tnsub').textContent = yt && Tune.on(yt) ? '年度已經記了，這裡不用再勾' : '直接調機器，基準沒換也要記';
    const t = rep.tune || {}, on = t.on === 'Y', a = asking(), v = t.v || {};
    $('#tnask').hidden = !a; if (a) $('#tnask p').textContent = `${jumpText(jumps(rep, vm), rep)}。是不是有調機？`;
    $('#tnbox').hidden = !on; if (!on) return;
    $$('[data-tn]', box).forEach(x => { const [k, e] = x.dataset.tn.split('.'); x.checked = !!((v[k] || {})[e] || {}).on; });
    $$('[data-tv]', box).forEach(x => { const [k, e] = x.dataset.tv.split('.'); x.hidden = !((v[k] || {})[e] || {}).on; if (!x.hidden) $(`#tn-${k}-${e}-b`).placeholder = Tune.live(rep, vm.o, k, e) || ' '; });
    const n = [...new Set([...ppl('insps'), VEND, ...(t.by || [])])], h = n.map(p => `<label><input type="checkbox" data-tw="${esc(p)}">${esc(p)}</label>`).join(''), w = $('#tnby'); if (w.dataset.html !== h) { w.innerHTML = h; w.dataset.html = h; }
    $$('[data-tw]', w).forEach(x => { x.checked = (t.by || []).includes(x.dataset.tw); });
    const s = Tune.text(rep, vm.o), own = !fx && !bare(rep.note), y = $('#tnsay'), same = Tune.items(rep, vm.o).filter(x => ok(num(x.a)) && num(x.a) === num(x.b)).map(x => x.e);
    const g = (same.length ? `${esc(same.join('、'))} 調前和調後一樣：調完重量，把讀數改成新的，調後會自動更新。` : '') + (!s || fx || same.length ? '' : own ? (rep.note.includes(s) ? '' : `總評是自己打的，沒有自動加「${esc(s)}」。<button class="btn sm" type="button" id="tnadd">加到總評最前面</button>`) : `總評會寫：${esc(s)}，…`);
    if (y.dataset.html !== g) { y.innerHTML = g; y.dataset.html = g; }
  }

  let filesIn = Promise.resolve();              // 附件讀完了沒，完成存檔前要等它
  function openRep(id) {
    const s = Store.d.reports[id];
    rep = s ? merge(M.blank(id, ''), s) : fresh(); undo = spot = null; dateWas = rep.date || ''; last[rk] = s ? id : '';
    if ($('#form').dataset.form !== rk) { $('#form').dataset.form = rk; paginate(); pg = 0; }
    A = { files: [], pick: {} }; const at = rep.id; pulled = {};
    load($('#v-month'), rep); paintMo(); turn(id === undefined ? 0 : pg); listReps(); showFiles(); pullMonth();
    filesIn = Store.files.get(at).then(v => { if (v && rep.id === at) { A = v; showFiles(); } });
  }
  function merge(a, b) { Object.keys(b).forEach(k => { a[k] = a[k] && b[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? merge(a[k], b[k]) : b[k]; }); return a; }

  function listReps() {
    const r = Object.values(Store.d.reports).filter(x => x.m === rk && !x.ext).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.at || 0) - (a.at || 0)));
    if (!r.some(x => x.id === rep.id)) r.unshift(rep);
    const yOf = x => (x.date || today()).slice(0, 4), yr = yOf(rep), ys = [...new Set(r.map(yOf))].sort().reverse();   // 日期選單只列同一年，年度另外選
    $('#ryear').innerHTML = ys.map(y => `<option value="${y}">${y}</option>`).join(''); $('#ryear').value = yr; $('#ryear').hidden = ys.length < 2;
    $('#rlist').innerHTML = r.filter(x => x.id === rep.id || yOf(x) === yr).map(x => `<option value="${esc(x.id)}">${esc(ymd(x.date) || '沒有日期')}${x.id === rep.id && !Store.d.reports[x.id] ? '（新的）' : x.draft ? '（暫存）' : x.done ? '（已出 PDF）' : x.fin ? '（完成）' : ''}</option>`).join('');
    $('#rlist').value = rep.id; $('#rdel').disabled = !Store.d.reports[rep.id];
  }

  function paintMo() {
    const { EL, SEC } = M; cx = ctxOf(rep); vm = M.run(rep, cx);
    const f = $('#v-month'); paint(f, rep, vm, vm.bad);
    if ($('#x80')) $('#x80').hidden = !EL.some(e => vm.info.x[e]);
    $$('#x80 .note').forEach(x => x.classList.toggle('good', /，合格$/.test(x.textContent)));
    $$('.odr', f).forEach(x => { x.hidden = !$$('output', x).some(o => o.textContent); });
    hints(); follow(); sums(); either(); marks(f, rep); paintSel(); paintCmp(); paintStat(); paintTune(); paintNb(); paintNext();
    const word = s => { const n = vm.need[s].length; return { none: '還沒填', part: n ? `還有 ${n} 格` : s === 'a6' ? '要加測' : '看說明', pass: '合格', fail: '超出', skip: '' }[vm.st[s]]; };
    $$('[data-st*="|"]', f).forEach(t => { const [s, l] = t.dataset.st.split('|'), es = l.split(','), n = vm.need[s].filter(p => es.includes(p.split('.')[1])).length, c = es.some(e => vm.bad['err.' + e]) ? 'fail' : !n ? (es.every(e => vm.o['err.' + e]) ? 'pass' : 'part') : n === es.length * 3 ? 'none' : 'part'; t.className = 'st ' + c; t.disabled = !/none|part/.test(c); t.textContent = { fail: '超出', pass: '合格', none: '還沒填' }[c] || (n ? `還有 ${n} 格` : '看上面儀器'); });
    SEC.forEach(([s]) => $$(`[data-st="${s}"]`).forEach(t => { t.textContent = word(s); t.className = 'st ' + vm.st[s]; t.disabled = !/none|part/.test(vm.st[s]); }));
    M.TABS.forEach(([, all], i) => {
      const ids = fx ? all.filter(k => vm.st[k] !== 'skip') : all, b = $('#tab-' + i), a = ids.map(k => vm.st[k]); b.hidden = fx && all.length > 0 && !ids.length; const n = ids.reduce((x, k) => x + vm.need[k].length, 0), st = M.TABS[i][0] === '歷次' || b.hidden || (fx && !i) ? '' : !ids.length ? vm.total : a.includes('fail') ? 'fail' : a.every(x => x === 'pass') ? 'pass' : '';
b.className = st; const w = { fail: '！', pass: '✓' }[st] || (n ? String(n) : ids.length ? '…' : ''); b.querySelector('span').textContent = w; b.setAttribute('aria-label', `${M.TABS[i][0]}，${{ fail: '超出容許值', pass: '合格' }[st] || (n ? `還有 ${n} 格` : '還沒完成')}`);
    });
    const t = $('#total'); t.classList.remove('go'); t.textContent = { pass: '合格', fail: '不合格' }[vm.total] || `還有 ${vm.left} 格`; t.className = vm.total;
    if (fx) t.textContent = { pass: '都在容許值內', fail: '有項目超出' }[vm.total] || (vm.left ? `還有 ${vm.left} 格` : '還沒填完');
    if (!vm.total && vm.left) t.classList.add('go');
    foldKit(false); $('#ttl').textContent = titleOf(rep);
    const n = $('#note'); if (!n) return; if (n !== document.activeElement) n.value = vm.note;
    $('#autonote').hidden = rep.note === null || rep.note === undefined;
  }

  // 儀器和溫壓填好後收成一行，換頁或重新打開時才收，打字時不動
  function foldKit(shut) {
    const box = $('#form .kitline'); if (!box || !rep) return; const p = box.parentElement, t = vm.tip, full = ['meter', 'chamber', 'T', 'P'].every(k => !bare(rep[k])) && !t.T && !t.P && !t.meter && !t.chamber;
    if (!full) p.classList.remove('shut'); else if (shut) p.classList.add('shut');
    box.firstElementChild.innerHTML = [`${esc(nick(rep.meter))}<b>${esc(rep.meter)}</b>`, `游離腔 <b>${esc(rep.chamber)}</b>`, `<b>${esc(rep.T)}</b> °C`, `<b>${esc(rep.P)}</b> ${esc(rep.Pu || 'mmHg')}`, `C<sub>tp</sub> <b>${esc(vm.o.ctp || '')}</b>`].map(x => `<span>${x}</span>`).join('');
  }

  function touch(auto) {                       // 有改就存，停手 0.7 秒後送出；完成後又改，就回到暫存
    if (rep.fin && !auto) { delete rep.fin; rep.draft = 1; rep.again = 1; }
    rep.at = Date.now(); changed = true; paintMo(); clearTimeout(timer);
    timer = setTimeout(saveNow, 700);
  }
  function saveNow() { clearTimeout(timer); if (!changed) return; changed = false; last[rk] = rep.id; Store.put('reports', rep.id, rep); listReps(); }

  /* ================= 附件：讀 PDF、填表 ================= */
  let pdfjs = null;
  async function getPdfjs() {
    if (!pdfjs) { pdfjs = await import(new URL('../lib/pdf.min.js', HERE).href); pdfjs.GlobalWorkerOptions.workerSrc = new URL('../lib/pdf.worker.min.js', HERE).href; }
    return pdfjs;
  }
  const usable = p => p && num(p.flat) < 50 && num(p.sym) < 50;

  // 每個能量挑一次量測：預設最後一次；同一次有重印就用讀得到數字、最後拖進來的
  function pickBa() {
    const by = {}, res = {};
    const { E } = M;
    A.files.forEach((f, fi) => f.pages.forEach(p => { if (p.kind === 'ba' && E.includes(p.e) && p.ax) { const g = by[p.e] || (by[p.e] = {}); (g[p.when || ''] || (g[p.when || ''] = [])).push({ ...p, fi }); } }));
    E.forEach(e => {
      if (!by[e]) return;
      const sets = Object.keys(by[e]).sort().map(w => { const b = ax => by[e][w].filter(p => p.ax === ax).sort((a, c) => (usable(c) ? 1 : 0) - (usable(a) ? 1 : 0) || c.fi - a.fi || c.i - a.i)[0]; return { when: w, X: b('X'), Y: b('Y') }; });
      res[e] = { sets, cur: sets.find(s => s.when === A.pick[e]) || sets[sets.length - 1] };
    });
    return res;
  }
  const mccOf = (e, ph) => { const a = A.files.flatMap(f => f.pages.filter(p => p.kind === 'mcc' && p.e === e && !p.ph === !ph).map(p => ({ ...p, file: f.name }))).sort((x, y) => (x.when < y.when ? -1 : 1)); return a[a.length - 1]; };   // 同一個能量用最後一次
  const others = () => A.files.filter(f => f.pages.some(p => p.kind === 'other'));
  const lfPages = () => A.files.flatMap((f, fi) => f.pages.filter(p => p.kind === 'lf').map(p => ({ ...p, fi })));

  async function take(list, grp) {
    if (fx && mk === 'L1' && !grp && [...list].some(f => /\.mcc$/i.test(f.name))) return askGrp(list);
    const msg = []; if (document.activeElement && document.activeElement.dataset.f) document.activeElement.blur();   // 游標停著的那格也要能填
    for (const f of list) {
      const mcc = /\.mcc$/i.test(f.name);
      if (!mcc && !/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { msg.push(`${f.name} 不是 PDF${mk !== 'L2' ? ' 或 .mcc' : ''}`); continue; }
      $('#fmsg').innerHTML = `<p class="tip">讀取 ${esc(f.name)}…</p>`;
      try {
        const bytes = new Uint8Array(await f.arrayBuffer()); let pages;
        if (mcc) {
          const t = new TextDecoder('latin1').decode(bytes), Y = isY(mk), two = mk === 'L2' ? null : MCC.read(t), wt = two ? null : Tank.read(t);
          if (Y && two) { msg.push(`${f.name} ${mk === 'L2Y' ? '不是水箱的檔，沒有加入' : '是 2D array 的檔，請到 L1 月報或 L1 維修後檢測放'}`); continue; }
          if (!Y && wt) { msg.push(`${f.name} 是水箱的檔，請到 ${mac()} 年度的「深度劑量」放`); continue; }
          const got = Y ? wt : two; if (!got || !(Y ? got.scans : [got]).every(x => M.E.includes(x.e))) { msg.push(`${f.name} 讀不出 ${mk.slice(0, 2)} 的${Y ? '水箱' : '平坦性'}資料，沒有加入`); continue; }
          if (grp === 'ph') got.ph = 1; pages = [got];
        }
        else if (isY(mk)) { const lib = await getPdfjs(), task = lib.getDocument({ data: bytes.slice(0), isEvalSupported: false }), d = await task.promise; pages = [{ kind: 'other', n: d.numPages }]; await task.destroy(); }
        else { const q = await ReadPDF.read(await getPdfjs(), bytes); pages = q.kind ? q.pages.filter(p => p.kind) : [{ kind: 'other', n: q.n }]; }
        const ph = grp === 'ph' && mcc, keep = !mcc; A.files = A.files.filter(x => x.name !== f.name || !!(x.pages[0] || {}).ph !== ph); A.files.push({ name: f.name, bytes: keep ? bytes : null, pages });   // .mcc 讀完只留數值和曲線點，原檔不上傳
        if (!rep.date) { const p = pages.find(q => q.when || q.date); if (p) rep.date = (p.when || p.date).slice(0, 10); }
        const has = k => pages.some(p => p.kind === k); apply(has('ba') || has('mcc'), has('lf')); if (has('tank')) tankFill(); if (fx && (has('ba') || pages.some(p => p.kind === 'mcc' && !p.ph))) rep.sel.a7 = 1; if (fx && has('lf')) rep.sel.a11 = 1;
      } catch (e) { msg.push(`${f.name} 打不開，檔案可能壞了或有密碼`); }
    }
    Store.files.set(rep.id, A); load($('#v-month'), rep); touch(); showFiles(msg); if ($('#fmsg').innerHTML) panel(true);
  }
  function apply(ba, lf) {
    if (ba) {
      const b = pickBa(), put = (e, o) => { rep.fs[e] = { ...rep.fs[e], ...o }; };
      M.E.forEach(e => {
        const c = mk === 'L1' ? mccOf(e) : null, f2 = v => fix(v, 2);
        if (c && e === '6FFF') { put('6FFF', { fx: f2(c.X.m3), fy: f2(c.Y.m3), sx: f2(c.X.sym), sy: f2(c.Y.sym) }); put('8FFF', { fx: f2(c.X.m8), fy: f2(c.Y.m8) }); }
        else if (c) put(e, { fx: f2(c.X.flat), fy: f2(c.Y.flat), sx: f2(c.X.sym), sy: f2(c.Y.sym) });
        const h = fx && mk === 'L1' ? mccOf(e, 1) : null;                      // 有假體：另外存一組
        if (h && e === '6FFF') { rep.fsp['6FFF'] = { fx: f2(h.X.m3), fy: f2(h.Y.m3), sx: f2(h.X.sym), sy: f2(h.Y.sym) }; rep.fsp['8FFF'] = { fx: f2(h.X.m8), fy: f2(h.Y.m8) }; }
        else if (h) rep.fsp[e] = { fx: f2(h.X.flat), fy: f2(h.Y.flat), sx: f2(h.X.sym), sy: f2(h.Y.sym) };
        if (!b[e]) return;                      // 有 BeamAdjust 的 PDF 就以它印的數字為準
        const { X, Y } = b[e].cur, F3 = e === '6FFF';
        if (F3 ? X && ok(num(X.sym)) : usable(X)) put(e, F3 ? { sx: X.sym } : { fx: X.flat, sx: X.sym });
        if (F3 ? Y && ok(num(Y.sym)) : usable(Y)) put(e, F3 ? { sy: Y.sym } : { fy: Y.flat, sy: Y.sym });
      });
    }
    if (lf) {
      if (mk === 'L2') lfPages().forEach(p => M.PH.forEach(e => { if (p.e[e]) rep.lf[e] = { ...rep.lf[e], ...p.e[e] }; }));
      else {
        const g = []; lfPages().forEach(p => M.LF.forEach(e => { const q = p.e[e]; if (!q) return; const w = (u, v) => fix((num(q[u]) + num(q[v])) / 10, 2); rep.lf[e] = { X: w('RX1', 'RX2'), Y: w('RY1', 'RY2') };
          JAW.forEach(j => { const d = num(q['D' + j]); g.push(Math.abs(ok(d) ? d : num(q['R' + j]) - num(q['L' + j]))); }); }));
        const m = Math.max(...g.filter(ok)); if (ok(m)) rep.lfm = fix(m, 2);
      }
    }
  }

  function askGrp(list) {                       // 直接拖進來的 .mcc 看不出有沒有假體，要問
    const l = [...list], f = ask(`<h2>這些 .mcc 是哪一組？</h2><p>${l.filter(x => /\.mcc$/i.test(x.name)).map(x => esc(x.name)).join('<br>')}</p><div class="row"><button class="btn" type="button" data-no>取消</button><button class="btn" type="button" id="gph">有假體</button><button class="btn main">無假體</button></div>`, () => { setTimeout(() => take(l, 'np')); });
    f.querySelector('#gph').onclick = () => { dlg.close(); take(l, 'ph'); };
  }

  /* ================= 水箱：L1 年度 A3-26 ================= */
  const scans = () => A.files.flatMap(f => f.pages.filter(p => p.kind === 'tank').flatMap(p => p.scans.map(x => ({ ...x, file: f.name }))));
  // R80 的基準深度：設過基準就用基準，沒有就用上一份年度填的深度
  function r80Ref(r) {
    if (r.m === 'L2Y') return Object.fromEntries(L2Y.EL.map(e => [e, num((Calc.base(Repair.strip(Store.d.base.L2Y, r.id), 'rd_' + e, r.date) || {}).v)]));
    const b = Repair.strip(Store.d.base.L1Y, r.id), p = Object.values(Store.d.reports).filter(x => x.m === 'L1Y' && !x.ext && x.id !== r.id && x.date < (r.date || '9999')).sort((a, c) => (a.date < c.date ? 1 : -1));
    return Object.fromEntries(L1Y.EL.map(e => { const h = Calc.base(b, 'rd_' + e, r.date), q = p.map(x => num((x.r80 || {})[e])).find(ok); return [e, h ? num(h.v) : q]; }));
  }
  const tctx = () => { const ref = r80Ref(rep); if (mk === 'L1Y') L1Y.EL.forEach(e => { if (!ok(ref[e]) && !(rep.tkm || {})[e]) ref[e] = num(rep.r80[e]); }); return { m: mac(), ref, tk: rep.tk, all: scans() }; };
  // 量測日期跟檢查日期不同：整批只問一次
  const tankDay = all => { const d = [...new Set(all.map(x => x.when.slice(0, 10)).filter(x => x && x !== rep.date))].sort().map(ymd).join('、'); return d && { lv: 'yel', code: 'date', day: d, t: `量測日期是 ${d}，跟檢查日期 ${ymd(rep.date)} 不同`, s: { id: '_' }, done: (((rep.tk || {})._ || {}).ok || {}).date === d }; };
  const tankOpen = lv => { if (!isY(mk)) return []; const c = tctx(); const d = tankDay(c.all); return c.all.flatMap(x => Tank.open(Tank.check(x, c)).map(y => ({ ...y, s: x }))).concat(d && !d.done ? [d] : []).filter(y => !lv || y.lv === lv); };
  function tankFill() {
    const o = Tank.fill(scans(), tctx()); Object.assign(rep.q, o.q); if (mk === 'L2Y') Object.assign(rep.r80, o.m); else { Object.assign(rep.r80, o.r80); Object.assign(rep.rp, o.rp); } rep.tkm = o.m;
  }
  const scanName = x => `${x.e} ${x.type === 'PDD' ? (Tank.isE(x) ? (x.fixed ? 'PDD' : 'PDI') : 'PDD') : x.type + ' 剖面'}`;
  function paintTank() {
    const box = $('#tank'); if (!box) return; const c = tctx(), o = { PDD: 0, X: 1, Y: 1 }, l = c.all.map((x, i) => [x, i]).sort(([a], [b]) => o[a.type] - o[b.type] || M.E.indexOf(a.e) - M.E.indexOf(b.e) || (a.type < b.type ? -1 : a.type > b.type ? 1 : 0)), dev = [...new Set(c.all.map(x => x.dev))].join('、');
    if (!l.length) { box.innerHTML = '<p class="tip">可以一次選好幾個檔。讀進來會自動填下面的 D100、R80，漏掉的步驟會用紅色、黃色提醒。</p>'; return; }
    const f = (n, v) => `<span>${n} <b>${v}</b></span>`;
    const day = tankDay(c.all);
    box.innerHTML = (day && !day.done ? `<p class="tkm yel day"><span>${esc(day.t)}</span><button class="btn sm" type="button" data-tk="_" data-okc="date">確認沒問題</button></p>` : '') + l.map(([x, i]) => {
      const r = Tank.check(x, c), op = Tank.open(r), lv = op.some(y => y.lv === 'red') ? 'red' : op.length ? 'yel' : r.old ? 'old' : 'good', sh = x.type === 'PDD' && Tank.isE(x) && ((rep.tk || {})[x.id] || {}).sh;
      const v = x.type !== 'PDD' ? (ok(x.w) ? [f('寬', fix(Tank.sid(x), 2) + ' cm'), f('中心', Calc.sgn(x.c, 2) + ' mm'), f('平坦', fix(x.flat, 2) + '%'), f('對稱', fix(x.sym, 2) + '%')] : []) : Tank.isE(x) ? [f('R80', fix(x.r80 + r.sh, 2) + ' mm'), f('R50', fix(x.r50 + r.sh, 2) + ' mm')] : [f('D100', fix(x.d100, 2) + '%')];
      return `<div class="tk ${lv}"><p class="tkh"><b>${scanName(x)}</b><small>${esc(x.fy)}×${esc(x.fx)}　${esc(ymd(x.when).slice(0, 16))}</small><span class="tkv">${v.join('')}</span><span class="tks">${{ red: '要處理', yel: '請確認', old: '留存', good: r.use ? '已填入' : '只供參考' }[lv]}</span></p>${r.note ? `<p class="tkn">${esc(r.note)}${sh !== false && sh !== undefined ? ` <button class="lk" type="button" data-tk="${i}" data-sh="">重選</button>` : ''}</p>` : ''}${r.l.map(y => `<p class="tkm ${y.done ? 'ok' : y.lv}"><span>${esc(y.t)}</span>${y.done ? '<i>已確認</i>' : y.pick ? `<span class="row"><button class="btn sm" type="button" data-tk="${i}" data-sh="-1.2">幫我補 −1.2 mm</button><button class="btn sm" type="button" data-tk="${i}" data-sh="0">已經 shift，照檔案</button></span>` : y.lv === 'yel' ? `<button class="btn sm" type="button" data-tk="${i}" data-okc="${y.code}">確認沒問題</button>` : ''}</p>`).join('')}</div>`; }).join('') + `<p class="tip">檔案裡的機器名稱是 ${esc(dev || '空白')}${mk === 'L2Y' && /L2|synergy/i.test(dev) ? '' : `，分不出哪一台，這裡一律當成 ${mac()}`}。X、Y 剖面只供參考，不會填進表單。</p>`;
  }
  function tankPick(q) {
    const x = q.tk === '_' ? { id: '_' } : scans()[+q.tk]; if (!x) return; rep.tk = rep.tk || {}; const t = rep.tk[x.id] = rep.tk[x.id] || {};
    if ('okc' in q) t.ok = { ...(t.ok || {}), [q.okc]: q.okc === 'date' ? tankDay(scans()).day : 1 }; else if (q.sh === '') delete t.sh; else t.sh = Number(q.sh);
    tankFill(); load($('#v-month'), rep); touch(); showFiles();
  }

  /* ================= 維修後檢測 ================= */
  const macOf = m => m.replace(/R$/, ''), isFix = m => /R$/.test(m);
  // 計算要用的資料：維修後和年度要扣掉自己設的基準，才比得出差多少；月報要知道上一份是哪天，好寫基準重做的說明
  function ctxOf(r) {
    const own = Store.d.base[macOf(r.m)], c = { cals: cals(), base: isFix(r.m) || isY(r.m) ? Repair.strip(own, r.id) : own, own };
    if (isMo(r.m)) {
      c.since = Object.values(Store.d.reports).filter(x => x.m === r.m && x.id !== r.id && !x.ext && x.date && x.date < r.date).map(x => x.date).sort().pop() || '';
      // 月報勾了「設為新基準」：不管存進基準了沒，這份自己都用現在量到的值當基準
      const k = nbOf(r), on = Object.keys(k).length; if (on || Repair.mine(own, r.id).length) { c.base = Repair.strip(own, r.id); if (on) c.base = Repair.write(c.base, r, nbPicks(r, MODS[r.m].run(full(r), c)), nbSrc(r), ''); }
    } return c;
  }

  /* ================= 月報：設為新基準 =================
     rep.nb = { 'a7.6X': 1 或 0 } 是自己勾過的；還在暫存時，沒勾過的照同一天年度的調機紀錄先勾好，完成存檔才定下來。 */
  const moOf = y => Object.values(Store.d.reports).filter(x => x.m === y.m.slice(0, 2) && x.date && x.date === y.date && !x.ext).sort((a, b) => (b.at || 0) - (a.at || 0));      // 年度當天的月報
  const yearOf = r => Object.values(Store.d.reports).filter(x => x.m === r.m + 'Y' && x.date && x.date === r.date && !x.ext).sort((a, b) => (b.at || 0) - (a.at || 0))[0];
  function nbHint(r) {                         // 有調的能量勾平坦對稱；水箱調能量再勾光子、電子 PDD；調輸出才勾輸出劑量
    const y = r.draft && yearOf(r), s = {}; if (y) Tune.items(full(y)).forEach(({ k, e }) => { s['a7.' + e] = 1; if (k === 'out') s['a1.' + e] = 1; if (k === 'en') s[pddOf(e)] = 1; }); return s;
  }
  const nbOf = r => Object.fromEntries(Object.entries({ ...nbHint(r), ...r.nb }).filter(x => x[1]));
  const nbPicks = (r, v) => Repair[r.m + 'R'].month(full(r), v, nbOf(r), Store.d.base[r.m]), nbSrc = r => (yearOf(r) ? '年度校驗' : '調機');
  const pddOf = e => (/E$/.test(e) ? 'a6.' : 'a5.') + e;
  const nbHtml = () => `<section class="pan" id="s-nb" hidden><h2><b>設為新基準</b><small>有勾的，這份就用新基準；沒勾的，照原本的基準比</small></h2>${tbl(hd(M.E, '哪些要換'), '<tbody>' + [['平坦對稱', e => 'a7.' + e], ['輸出劑量', e => 'a1.' + e], ['光子、電子 PDD', pddOf]].map(([t, f]) => tr(t, M.E.map(e => `<td><label class="tnc"><input type="checkbox" data-mb="${f(e)}" aria-label="${e} ${t}設為新基準"></label></td>`))).join('') + '</tbody>', 112).replace('<table', '<table class="tnm"')}<div id="nbsay"></div></section>`;
  function paintNb() {
    const box = $('#s-nb'); if (!box) return; const y = yearOf(rep), k = nbOf(rep), on = Object.keys(k), l = on.length ? nbPicks(rep, vm) : [], set = new Set(l.map(x => x.k));
    box.hidden = !(on.length || ((rep.draft || rep.fin) && (y || Tune.on(rep)))); $$('[data-mb]', box).forEach(x => { x.checked = !!k[x.dataset.mb]; });
    $$('#form [data-b]').forEach(x => { const td = x.closest('td'); if (td) td.classList.toggle('newb', x.dataset.doc === mk && set.has(x.dataset.b)); });
    if (box.hidden) return; const it = y ? Tune.items(full(y)) : [], T = { a7: '平坦對稱', a1: '輸出劑量', a5: '光子 PDD', a6: '電子 PDD' }, K = { a7: e => 'fx_' + e, a1: e => 'od_' + e, a5: e => (mk === 'L1' ? 'tref_' : 'pdd_') + e, a6: e => 'r80_' + e };
    const by = Tune.KIND.map(([g, , t]) => [t || '輸出劑量', it.filter(x => x.k === g).map(x => x.e)]).filter(x => x[1].length);
    const no = on.filter(p => { const [g, e] = p.split('.'); return !set.has(K[g](e)); }).map(p => { const [g, e] = p.split('.'); return `${e} ${T[g]}`; }), hit = on.length ? Object.values(Store.d.reports).filter(x => x.m === mk && !x.ext && x.id !== rep.id && x.date >= rep.date).map(x => ymd(x.date)).sort() : [];
    const t = [y && (by.length ? `年度有調：${by.map(([n, es]) => `${es.join('、')} ${n}`).join('；')}。` : Tune.on(y) || Tune.old(y) ? '年度有調機，但沒寫是哪個能量，要換的請自己勾。' : '年度沒有記調機，都照原本的基準比。'), no.length && `${no.join('、')} 還沒量完，填好才會換。`, l.length && '紫色底是新基準，差值會是 0。跟舊基準差多少，記在「歷次」的調機紀錄。按「完成存檔」才正式換。'].filter(Boolean);
    $('#nbsay').innerHTML = t.map(s => `<p class="tip">${esc(s)}</p>`).join('') + (hit.length ? `<p class="warn">${hit.join('、')} 的月報也會改用新基準比較。</p>` : '');
  }

  /* ---------- 年度做完，接當天的月報 ---------- */
  const lack2D = y => isY(y.m) && !!y.fin && !!y.date && !moOf(y).some(r => !MODS[r.m].need(full(r)).a7.length);      // 當天月報的平坦對稱還沒填完
  function paintNext() {
    const b = $('#nextbar'), on = isY(rk) && lack2D(rep); b.hidden = !on; if (on) b.innerHTML = `<span><b>下一步</b>　水箱撤掉後，全部能量重測 2D array，填當天的月報</span><button class="btn main" data-next="" type="button">${moOf(rep).length ? '接著填' : '填'} ${mac()} 月報</button>`;
  }
  function toMonth(y) {                        // 同一天有月報就開那份，沒有就新增；同月已有別份一樣先問
    const m = y.m.slice(0, 2), go = (id, set) => { want = { id, set }; const h = m.toLowerCase(); if (location.hash === '#' + h) show(h); else location.hash = h; }, s = moOf(y)[0], neu = () => go(undefined, { date: y.date }), t = s ? null : twin(m, y.date);
    if (s) go(s.id); else if (t) askTwin(t, () => go(t.id), neu); else neu();
  }
  const seg2 = (key, on) => `<span class="yn nb"><label><input type="radio" name="nb-${key}" data-nb="${key}" value=""${on ? '' : ' checked'}>只比較</label><label><input type="radio" name="nb-${key}" data-nb="${key}" value="1"${on ? ' checked' : ''}>設為新基準</label></span>`;
  function fixHtml() {
    return `<section class="pan"><h2><b>${mk} 檢測資料</b><small>不印正式報告，跟月報、年度分開記</small></h2><div class="flds fxf"><div class="fd" id="fxkind"><span>類型</span>${yn('kind', [['fix', '維修後'], ['cal', '年度校驗後']])}</div><label class="fd">檢測日期<input type="date" data-f="date" id="fx-date"></label><label class="fd wide"><span id="whyl">維修原因</span><input data-f="why" id="fx-why" autocomplete="off" placeholder=" "></label><label class="fd all">備註<textarea data-f="memo" id="fx-memo" rows="2"></textarea></label></div></section>
      <section class="pan"><h2><b>這次要測的項目</b><small>只勾要測的，其他頁面會收起來</small></h2><div class="sels">${M.SEC.map(([k, a, t]) => `<label><input type="checkbox" data-sel="${k}"><span><b>${t}</b><small>${a}</small></span></label>`).join('')}</div><p class="tip" id="selmsg"></p></section>`;
  }
  const PHSUB = () => `基準是 ${ymd(Calc.PH0)} 那組，只比較，不影響合不合格`;
  const phTbl = () => { const F = L1M.FE, n = { '6FFF': '6FFF<small>3 cm</small>', '8FFF': '6FFF<small>8 cm</small>' }, t = (h, es, m, a, b) => `<div><h3>${h}</h3>${flatTbl('l1', 'L1', es, m, a, b, '有假體 ')}</div>`;
    return `<section class="pan k-k" data-s="a7"><h2><b>有假體</b><small>${PHSUB()}</small>${pick('讀有假體 .mcc', 'ph')}</h2><div class="cols c2">${t('平坦性', F, n, 'fx', 'fy')}${t('對稱性', F.filter(e => e !== '8FFF'), {}, 'sx', 'sy')}</div></section>`; };
  const cmpHtml = () => '<div id="cmp"></div>';
  function paintSel() {
    if (!fx) return; const use = s => (s === 'kit' ? !!rep.sel.a1 : M.uses(rep, s));
    $$('#form [data-s]').forEach(x => { x.hidden = !use(x.dataset.s); }); $$('[data-sel]').forEach(x => { x.checked = !!rep.sel[x.dataset.sel]; });
    $('#fxkind').hidden = rep.kind !== 'cal';      // 年校後改在月報換基準，這個類型只留給以前開過的
    $('#whyl').textContent = rep.kind === 'cal' ? '說明' : '維修原因'; $$('#form .turn [data-tab]').forEach(b => { const at = +b.closest('.pg').id.slice(3); let n = +b.dataset.tab; if (n < at) return; while (n < M.TABS.length - 2 && M.SEC.some(([s]) => M.TABS[n][1].includes(s)) && !M.TABS[n][1].some(s => M.uses(rep, s))) n++; b.textContent = `下一頁：${M.TABS[n][0]}`; }); $('#selmsg').textContent = !rep.sel.a1 && (rep.sel.a5 || rep.sel.a6) ? 'A2-5、A2-6 會用到輸出劑量的讀數，所以「劑量」頁也會顯示讀數。' : '';
  }
  const doneOn = d => Object.values(Store.d.reports).filter(x => x.m === mk && !x.ext && x.date === d && (x.done || x.fin || !x.draft));     // 沒有暫存記號的舊月報也算做完
  // 新基準從哪天開始用：當天已經有做完的月報，就從隔天開始，免得改到那一份
  const startOf = () => { if (rep.from) return rep.from; if (!fx || !(rep.mo === rep.date || doneOn(rep.date).length)) return rep.date; const t = new Date(rep.date + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); };
  const picks = () => (fx ? M.picks(rep, vm, Store.d.base[mk]) : isY(mk) ? yPicks() : nbPicks(rep, vm));
  const yRows = () => (mk === 'L2Y' ? [...L2Y.PH.map(e => ({ key: 'q.' + e, k: 'q_' + e, e, t: 'Quality I', was: num(vm.o['b.q_' + e]), now: num(rep.q[e]), d: 4, u: '' })), ...L2Y.EL.map(e => ({ key: 'rd.' + e, k: 'rd_' + e, e, t: 'R80', was: num(vm.o['b.rd_' + e]), now: num(rep.r80[e]), d: 2, u: ' mm' }))].filter(x => ok(x.now)) : yRows1());
  const yRows1 = () => [...L1Y.PH.map(e => ({ key: 'q.' + e, k: 'q_' + e, e, t: 'D100', was: num(vm.o['b.q_' + e]), now: num(rep.q[e]), d: 4, u: '' })), ...L1Y.EL.map(e => ({ key: 'rd.' + e, k: 'rd_' + e, e, t: 'R80 深度', was: num(rep.r80[e]), now: num((rep.tkm || {})[e]), d: 2, u: ' mm' }))].filter(x => ok(x.now));
  const yPicks = () => yRows().filter(x => (rep.nb || {})[x.key]).map(x => ({ k: x.k, v: Calc.rnd(x.now, x.d), old: ok(x.was) ? x.was : '' }));
  function paintCmp() {
    if (isY(mk)) { const y = $('#ynb'), l = yRows(); y.innerHTML = l.length ? `<table class="cmp"><thead><tr><th></th><th>項目</th><th>基準</th><th>這次</th><th>要不要換</th></tr></thead><tbody>${l.map(x => `<tr><th scope="row">${x.e}</th><td>${x.t}</td><td class="par">${fix(x.was, x.d) || '—'}</td><td><b>${fix(x.now, x.d)}</b></td><td class="pk">${seg2(x.key, (rep.nb || {})[x.key])}</td></tr>`).join('')}</tbody></table>` : '<p class="tip">填好 D100，或放入水箱檔，這裡就能選要不要設為新基準。</p>'; keepFocus(y); return; }
    if (!fx) return; const T = vm.cmp, box = $('#cmp'), on = k => !!rep.nb[k], bad = c => ok(c.d) && Math.abs(Calc.rnd(c.d, 2)) > c.lim;
    const sg = c => (ok(c.d) ? Calc.sgn(c.d, 2) : '—'), dp = c => (/^pdd_/.test(c.k) ? 3 : M.BASE[c.k][1] ?? 2), hd2 = (g, t, sub) => `<h2><b>${t}</b><small>${sub}</small><button class="btn sm" type="button" data-nball="${g}">${T[g].every(x => on(x.key)) ? '全部只比較' : '全部設為新基準'}</button></h2>`;
    const wrap = (g, t, sub, head, rows, c = '') => (T[g] ? `<section class="pan">${hd2(g, t, sub)}<table class="cmp ${c}"><thead><tr><th>能量</th>${head.map(x => `<th>${x}</th>`).join('')}<th>這次要</th></tr></thead><tbody>${rows}</tbody></table></section>` : '');
    const one = g => (T[g] || []).map(x => { const c = x.cells[0]; return `<tr><th scope="row">${x.e}</th><td class="par">${fix(c.was, dp(c)) || '—'}</td><td><b>${fix(c.now, dp(c))}</b></td><td class="${bad(c) ? 'bad' : ''}">${sg(c)}</td><td class="pk">${seg2(x.key, on(x.key))}</td></tr>`; }).join('');
    const cell = c => (c && ok(c.now) ? `<td class="${bad(c) ? 'bad' : ''}"><b>${fix(c.now, 2)}</b><small>${fix(c.was, 2) || '—'}　${sg(c)}</small></td>` : '<td>—</td>');
    const near = c => ok(c.d) && !bad(c) && Math.abs(Calc.rnd(c.d, 2)) >= c.lim / 2;
    const tri = c => (c && ok(c.now) ? `<td class="par gl">${fix(c.was, 2) || '—'}</td><td>${fix(c.now, 2)}</td><td class="${bad(c) ? 'bad' : near(c) ? 'near' : ''}">${sg(c)}</td>` : '<td class="gl"></td><td></td><td></td>');
    const fsT = (t, i, j, w8, R = T.a7 || []) => `<section class="pan"><h3>${t}</h3><table class="cmp fs3"><thead><tr><th rowspan="2">能量</th><th colspan="3" class="gl">X</th><th colspan="3" class="gl">Y</th></tr><tr>${'<th class="gl">基準</th><th>實測</th><th>差</th>'.repeat(2)}</tr></thead><tbody>${R.map(x => `<tr class="${pe(x.e)}"><th scope="row">${x.e}${w8 && x.e === '6FFF' ? '<small>3 cm</small>' : ''}</th>${tri(x.cells[i])}${tri(x.cells[j])}</tr>${w8 && x.e === '6FFF' ? `<tr class="pt"><th scope="row">6FFF<small>8 cm</small></th>${tri(x.cells[4])}${tri(x.cells[5])}</tr>` : ''}`).join('')}</tbody></table></section>`;
    const a7 = T.a7 ? `<section class="pan">${hd2('a7', '平坦性、對稱性', '光子淡藍、電子淡橘；差接近容許值變橘，超出變紅')}<div class="cols c2">${fsT('平坦性', 0, 1, 1)}${fsT('對稱性', 2, 3, 0)}</div><p class="nbl"><span>設為新基準：</span>${T.a7.map(x => `<label class="${pe(x.e)}"><input type="checkbox" data-nb="${x.key}" value="1"${on(x.key) ? ' checked' : ''}>${x.e}</label>`).join('')}<small>沒勾就是只比較</small></p></section>` : '';
    const p = picks().filter(x => x.k !== 'flatdate'), from = startOf(), hit = p.length ? Object.values(Store.d.reports).filter(x => x.m === mk && !x.ext && x.date >= from).map(x => ymd(x.date)).sort() : [], had = Repair.mine(Store.d.base[mk], rep.id).length;
    // 有假體：跟 2025.09.20 的基準比，不變色，也不影響合不合格
    const pc = (e, k) => ({ was: num(vm.o[`phb.${e}.${k}`]), now: num(rep.fsp[e][k]), d: num(rep.fsp[e][k]) - num(vm.o[`phb.${e}.${k}`]), lim: Infinity }), pR = mk !== 'L1' ? [] : L1M.E.map(e => ({ e, cells: ['fx', 'fy', 'sx', 'sy'].map(k => pc(e, k)).concat(e === '6FFF' ? ['fx', 'fy'].map(k => pc('8FFF', k)) : []) })).filter(x => x.cells.some(c => ok(c.now)));
    const ph = pR.length ? `<section class="pan"><h2><b>有假體</b><small>${PHSUB()}</small></h2><div class="cols c2">${fsT('平坦性', 0, 1, 1, pR)}${fsT('對稱性', 2, 3, 0, pR)}</div></section>` : '';
    const any = Object.keys(T).length;
    const ae = document.activeElement, f = ae && box.contains(ae) ? (ae.dataset.nb ? `[data-nb="${ae.dataset.nb}"][value="${ae.value}"]` : ae.dataset.nball ? `[data-nball="${ae.dataset.nball}"]` : ae.id ? '#' + ae.id : '') : '';
    box.innerHTML = (any ? wrap('a1', '輸出劑量', '基準存這次量到的 cGy，月報合不合格還是跟 100 cGy 比', ['實測 cGy', '跟 100 差 %', '上次基準', '跟基準差 %'], (T.a1 || []).map(x => { const [a, b] = x.cells; return `<tr><th scope="row">${x.e}</th><td><b>${fix(a.now, 2)}</b></td><td class="${bad(a) ? 'bad' : ''}">${sg(a)}</td><td class="par">${fix(b.was, 2) || '—'}</td><td class="${bad(b) ? 'bad' : ''}">${sg(b)}</td><td class="pk">${seg2(x.key, on(x.key))}</td></tr>`; }).join('')) +
      wrap('a5', 'A2-5 光子 PDD', mk === 'L1' ? 'TPR15/5，容許值 ±2%' : '15 cm ÷ 5 cm，容許值 ±2%', ['基準', '實測', '差 %'], one('a5')) + wrap('a6', 'A2-6 電子 PDD', 'd80，容許值 ±2%', ['基準', '實測', '差 %'], one('a6')) +
      a7 : '<section class="pan"><p>輸出劑量、深度劑量、平坦性填好以後，這裡會列出跟目前基準差多少。</p></section>') + ph +
      (any ? `<section class="pan"><h2><b>新基準</b><small>按「完成存檔」才會換，舊的基準會留著</small></h2>${p.length ? `<div class="line"><span>從哪天開始用</span><input class="box dt" type="date" id="nbfrom" data-nbfrom value="${from}"></div><p class="tip">這次會換 ${p.length} 個基準值。${!rep.from && from !== rep.date ? `${ymd(rep.date)} 已經有月報，所以預設從隔天開始，那份月報不受影響。` : ''}</p>${hit.length ? `<p class="warn">${hit.join('、')} 的月報會改用新基準比較。</p>` : ''}` : `<p class="tip">${had ? '這份之前設過新基準，現在全部改成只比較，按「完成存檔」後會恢復原本的基準。' : '目前都是只比較，不會動到基準。'}</p>`}</section>` : '');
    if (f) { const z = box.querySelector(f); if (z) z.focus(); }
  }
  let nbFocus = '';
  const keepFocus = b => { if (nbFocus) { const z = b.querySelector(nbFocus); nbFocus = ''; if (z) z.focus(); } };

  /* ---------- 暫存、完成存檔 ---------- */
  const hm = t => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  function paintStat() {
    const t = $('#stat'), n = rep.fin ? nbCount(rep) : 0, lost = rep.fin && isMo(rk) && !n && Object.keys(nbOf(rep)).length > 0; t.className = rep.fin ? 'fin' : rep.draft ? 'dr' : '';
    t.textContent = lost ? '基準沒有存到，請再按完成存檔' : rep.fin ? `已完成${n && !isMo(rk) ? `，換了 ${n} 個基準` : ''}` : rep.again ? '改過了，要再完成存檔' : rep.draft ? (rep.kept ? `暫存 ${hm(rep.kept)}` : '暫存中') : '';
    $$('[data-save=fin]').forEach(b => { b.classList.toggle('main', !!rep.draft); }); $$('[data-pdf=mo]').forEach(b => { b.hidden = fx; b.classList.toggle('main', !!rep.fin || !rep.draft); });
  }
  function saveDraft() {                       // 本來就會自動存；按了馬上存，並標成暫存
    if (!rep.fin) { rep.draft = 1; rep.kept = Date.now(); } rep.at = Date.now(); changed = true; saveNow(); paintStat();
    $$('[data-save=draft]').forEach(b => { b.textContent = '已暫存'; clearTimeout(b.t); b.t = setTimeout(() => { b.textContent = '暫存'; }, 1800); });
  }
  function lacks() {                           // 還沒完成的地方，完成存檔和產生 PDF 共用
    const { E, EL, SEC } = M, yr = isY(mk), l = [], b = pickBa(), go = SEC.filter(([s]) => vm.need[s].length).map(([s, a, t]) => `<li><button class="lk" type="button" data-sec="${s}">${esc(a)} ${esc(t)}：${vm.need[s].length} 格</button></li>`), dose = !fx || rep.sel.a1, tl = t => go.push(`<li><button class="lk" type="button" data-sec="tune">${esc(t)}</button></li>`);
    Tune.miss(rep, vm.o).forEach(tl); if (asking()) tl(jumpText(jumps(rep, vm), rep) + '，是不是有調機？');
    if (dose && vm.tip.meter) l.push(vm.tip.meter); if (dose && vm.tip.chamber) l.push(vm.tip.chamber);
    EL.forEach(e => { const t = vm.tip['x.' + e]; if (t && !/合格$/.test(t) && (!fx || rep.sel.a6)) l.push(`A2-6 ${e}：${t}`); });
    if (fx) { if (bare(rep.why) && rep.kind !== 'cal') l.push('維修原因還沒寫'); if (!rep.insp) l.push('檢查人員空白'); return { go, l }; }
    if (!yr && !others().length && !E.every(e => b[e] || mccOf(e))) l.push(mk === 'L1' ? '還沒拖入完整的 BeamAdjust PDF 或 .mcc 原檔' : '還沒拖入完整的 BeamAdjust PDF'); if (!yr && !others().length && !lfPages().length) l.push('還沒拖入光照野報告');
    if (!rep.insp || !rep.rev) l.push('檢查人員或覆核人員空白，會留底線讓你簽名');
    return { go, l };
  }
  async function finish(then) {
    saveNow(); const me = rep.id; await filesIn; if (rep.id !== me) return;
    const stop = tankOpen().filter(x => x.lv === 'red' || x.pick), yel = tankOpen('yel').filter(x => !x.pick), li = x => `<li>${x.day ? '' : esc(scanName(x.s)) + '：'}${esc(x.t)}</li>`;
    if (stop.length) { const f = ask(`<h2>水箱檔還有要處理的</h2><ul>${stop.map(li).join('')}</ul><div class="row"><button class="btn" type="button" data-no>關閉</button><button class="btn main">去處理</button></div>`, () => { turn(pageOf('y6'), true); $('#s-tank').scrollIntoView({ block: 'start' }); }); return f; }
    const { go, l } = lacks(), p = picks(), from = startOf(), had = Repair.mine(Store.d.base[mk], rep.id).length, B = BASES[mk];
    const w = (k, v) => (v === '' ? '沒有' : B[k][1] && ok(num(v)) ? fix(num(v), /^pdd_/.test(k) ? 3 : B[k][1]) : v), chg = p.length ? `<h3 class="dh3">從 ${ymd(from)} 開始換成新基準</h3><div class="chg"><table class="cmp"><thead><tr><th>項目</th><th>原本</th><th>新的</th></tr></thead><tbody>${p.map(x => `<tr><th scope="row">${esc(B[x.k][0].replace(/ ?參考值/, ''))}</th><td>${esc(w(x.k, x.old))}</td><td><b>${esc(w(x.k, x.v))}</b></td></tr>`).join('')}</tbody></table></div>` : had ? '<p class="warn">這份之前設的新基準會取消，恢復原本的基準。</p>' : '';
    const run = () => {
      const now = Date.now(); if (yel.length) { rep.tk = rep.tk || {}; yel.forEach(x => { const t = rep.tk[x.s.id] = rep.tk[x.s.id] || {}; t.ok = { ...(t.ok || {}), [x.code]: x.day || 1 }; }); }
      if (p.length || had) { if (p.length && !isMo(rk)) rep.from = from; Store.put('base', mk, Repair.write(Store.d.base[mk], rep, p, fx ? Repair.KIND[rep.kind] + '檢測' : isMo(rk) ? nbSrc(rep) : '年度校驗', fx ? String(rep.why || '').trim() : '', now)); }
      if (isMo(rk)) { const h = { ...nbHint(rep), ...rep.nb }; if (Object.keys(h).length) rep.nb = h; }      // 勾選定下來，之後年度再改也不會跟著變
      rep.fin = now; delete rep.draft; delete rep.again; rep.at = now; changed = true; saveNow(); paintMo(); showFiles(); if (then) setTimeout(then);
    };
    if (!go.length && !l.length && !yel.length && !chg && !then) return run();
    const warn = go.length || l.length;
    return ask(`<h2>${warn ? '還有這些沒完成' : then ? '先完成存檔才能印' : '完成存檔'}</h2>${warn ? `<ul>${go.join('')}${l.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}${yel.length ? `<h3 class="dh3">水箱檔請確認</h3><ul>${yel.map(li).join('')}</ul>` : ''}${chg}${then && warn ? '<p class="tip">這份還在暫存，完成存檔後才能印。</p>' : ''}${acts(then ? '完成存檔並產生 PDF' : warn ? '照樣完成' : '完成存檔', warn ? '回去填' : '取消')}`, run);
  }

  function panel(on) { $('#drop').hidden = !on; $('#fbtn').setAttribute('aria-expanded', !!on); }
  function showFiles(msg = []) {
    const { E, PH } = M, b = pickBa(), lf = lfPages(), w = [...msg], names = l => l.join('、'), mc = E.filter(e => mccOf(e)), L1 = mk === 'L1', PRO = L1 ? 'Varian' : 'L_A';
    $('#files').innerHTML = A.files.map((f, i) => { const n = k => f.pages.filter(p => p.kind === k).length;
      return `<li><b>${n('ba') ? 'BeamAdjust' : n('mcc') ? (fx && mk === 'L1' ? (f.pages[0].ph ? '有假體' : '無假體') : '量測原檔') : n('tank') ? '水箱' : n('other') ? '其他附件' : '光照野報告'}</b><span class="grow">${esc(f.name)}，${[n('ba') && `平坦性 ${n('ba')} 頁`, n('lf') && `光照野 ${n('lf')} 頁`, n('mcc') && (fx ? `${f.pages[0].e}，原檔已留存` : `${f.pages[0].e}，自動畫一頁曲線`), n('tank') && `${f.pages[0].scans.map(x => `${x.e} ${x.type}`).join('、')}，原檔已留存`, n('other') && (isY(mk) ? `${f.pages[0].n} 頁，會接在最後` : `${f.pages[0].n} 頁，讀不到數字，會整份接在最後，請自己填表`)].filter(Boolean).join('、')}</span><button class="btn sm" type="button" data-rm="${i}">移除</button></li>`; }).join('') +
      E.filter(e => b[e] && b[e].sets.length > 1).map(e => `<li><span class="grow">${e} 量了 ${b[e].sets.length} 次，用哪一次？</span><select class="pick" style="width:auto" data-pick="${e}" aria-label="${e} 用哪一次量測">${b[e].sets.map(s => `<option value="${esc(s.when)}"${s === b[e].cur ? ' selected' : ''}>${esc(s.when.slice(11, 16) || '沒有時間')}，平坦性 ${esc([s.X, s.Y].filter(Boolean).map(p => p.flat).join(' / '))}</option>`).join('')}</select></li>`).join('');
    const have = E.filter(e => b[e]);
    if (L1 && !fx && !have.length && mc.length && mc.length < E.length) w.push(`量測原檔少了 ${names(E.filter(e => !mc.includes(e)))}`);
    if (L1) mc.forEach(e => { const d = mccOf(e).when.slice(0, 10); if (d && d !== rep.date && e === mc[0]) w.push(`量測原檔的日期是 ${ymd(d)}，跟檢查日期不同`); });
    if (have.length) {
      const lost = fx ? [] : E.filter(e => (!b[e] || !b[e].cur.X || !b[e].cur.Y) && !mc.includes(e)); if (lost.length) w.push(`BeamAdjust 少了 ${names(lost)}`);
      const soft = [];
      have.forEach(e => {
        const c = b[e].cur, bad = e === '6FFF' ? [] : [c.X, c.Y].filter(p => p && !usable(p)), p = c.X || c.Y;
        if (bad.length) w.push(`${e} 用 ${bad[0].proto || '別的'} 協定印出 ${bad[0].flat}，不能填。請改用 ${PRO} 重印再拖一次，或直接打數字`);
        else if (p.proto && p.proto !== PRO) soft.push(e);
        const want = L1 ? NaN : PH.includes(e) ? 100 : num((Calc.base(Store.d.base.L2, 'dep_' + e, rep.date) || {}).v);
        if (p.set && p.set !== e) w.push(`${e} 在 BeamAdjust 裡設定的是 ${p.set}、${p.depth} mm，請確認量的是 ${e}`);
        else if (ok(want) && ok(p.depth) && p.depth !== want) w.push(`${e} 在 BeamAdjust 裡的深度是 ${p.depth} mm，表單是 ${want} mm`);
      });
      if (L1 && b['6FFF'] && !mc.includes('6FFF')) w.push('6FFF 的 3 cm、8 cm 平坦性要自己從曲線讀，或把 .mcc 原檔一起拖進來');
      if (soft.length) w.push(`${names(soft)} 用的是 ${b[soft[0]].cur.X.proto} 協定，平常是 ${PRO}，請確認`);
      const dt = [...new Set(have.map(e => b[e].cur.when.slice(0, 10)).filter(d => d && d !== rep.date))]; if (dt.length) w.push(`BeamAdjust 的量測日期是 ${names(dt.map(ymd))}，跟檢查日期不同`);
    }
    lf.forEach(p => {
      if (p.dev && !p.dev.startsWith(mk)) w.push(`光照野報告的機器是 ${p.dev}，不是 ${mk}`);
      if (p.date && p.date !== rep.date) w.push(`光照野報告的日期是 ${ymd(p.date)}，跟檢查日期不同`);
    });
    if (lf.length) { const lost = (L1 ? M.LF : PH).filter(e => !lf.some(p => p.e[e])); if (lost.length) w.push(`光照野報告少了 ${names(lost)}`); }
    if (isY(mk)) { const o = tankOpen(); if (o.length) w.push(`水箱檔有 ${o.length} 個提醒，請到「深度劑量」看`); paintTank(); }
    $('#fmsg').innerHTML = w.map(t => `<p class="warn">${esc(t)}。</p>`).join('');
    const n = A.files.length, fb = $('#fbtn'); fb.textContent = `附件${n ? ' ' + n : ''}${w.length ? '，要注意' : ''}`; fb.classList.toggle('hot', !!w.length); $('#who').classList.toggle('hot', !!w.length); if (msg.length) panel(true);
  }

  /* ================= Point dose ================= */
  let pdTab = 'form', pd0 = '', pdOld = false, pdq = ''; const pdOpen = new Set();      // pd0：上次存檔（或剛開始）的樣子；pdOld：從名單打開的
  const pdDirty = () => !!pd && JSON.stringify(pd) !== pd0;
  const pdLoose = () => pdDirty() && (!!pd.id || !bare(pd.no) || pd.beams.some(b => !bare(b.tps) || b.r.some(x => !bare(x))));    // 有填東西還沒存
  const pdAll = () => Object.values(Store.d.pdose);
  function pdHtml() {
    const M = PD.MACH[pd.m], F = 'pd';
    const seg = (f, a) => `<span class="yn">${a.map(([v, t]) => `<label><input type="radio" name="pd-${f}" id="pd-${f}-${v}" data-f="${f}" value="${v}">${t}</label>`).join('')}</span>`;
    const tx = (f, t, x = '') => `<label class="fd">${t}<input data-f="${f}" id="pd-${f}" autocomplete="off" placeholder=" " ${x}></label>`;
    const fb = (k, t, doc = 'L1') => `<span>${t} ${bt(`${k}_${pd.e}`, doc)}</span>`;
    const c = (h, x) => x.replace('<td>', `<td data-h="${h}">`);
    return `<div class="top">${seg('m', [['L1', 'L1 Edge'], ['L2', 'L2 Synergy']])}${seg('e', M.e.map(e => [e, e]))}<span class="grow"></span>
      <span class="saves pdsv"><span id="stat" class="pdst" role="status"></span><button class="btn" id="pdnew" type="button">新的病人</button><button class="btn" id="pdagain" type="button">同一點再打一次</button><button class="btn main" id="pdnext" type="button">量下一個點</button><button class="btn main" id="pdsave" type="button">存檔</button></span></div>
    <p class="warn" id="pdwarn" hidden></p>
    <section class="pan res" role="status"><span class="lab">合計誤差</span><b id="pderr"></b><span id="pdres"></span><span>實測 <output data-sum="dose"></output> cGy</span><span>TPS <output data-sum="tps"></output> cGy</span><label>容許值 ±<input class="box" data-f="tol" id="pd-tol" data-n inputmode="decimal" aria-label="容許值">%</label></section>
    <section class="pan"><h2><b>讀數</b><small>可以量整個計畫，也可以一條射束填一列</small><button class="btn sm" id="addbeam" type="button">加一條射束</button></h2>
      <table class="stack"><colgroup><col style="width:130px"><col style="width:100px"></colgroup><thead><tr><th>射束</th><th>TPS <i>cGy</i></th><th>R1 <i>nC</i></th><th>R2 <i>nC</i></th><th>R3 <i>nC</i></th><th>平均 <i>nC</i></th><th>實測 <i>cGy</i></th><th>誤差 <i>%</i></th><th style="width:48px"></th></tr></thead><tbody>
      ${pd.beams.map((b, i) => `<tr><td class="nm"><input class="txt" data-f="beams.${i}.n" id="pd-beam${i}-n" autocomplete="off" aria-label="第 ${i + 1} 條射束名稱"></td>${c('TPS cGy', inp(F, `beams.${i}.tps`, `第 ${i + 1} 條 TPS 劑量`))}${[0, 1, 2].map(k => c(`R${k + 1} nC`, inp(F, `beams.${i}.r.${k}`, `第 ${i + 1} 條讀數 ${k + 1}`))).join('')}<td data-h="平均"><output data-bm="${i}.avg"></output></td><td data-h="實測 cGy"><output data-bm="${i}.dose"></output></td><td data-h="誤差 %"><output data-bm="${i}.err"></output></td><td class="rm">${pd.beams.length > 1 ? `<button class="del" type="button" data-delbeam="${i}">刪除</button>` : ''}</td></tr>`).join('')}</tbody></table></section>
    <div class="cols c2"><section class="pan"><h2><b>病人與計畫</b><small>計畫名稱和備註請不要打姓名</small><button class="btn sm" id="pddel" type="button">刪除這筆</button></h2><div class="flds pdf3">
      <div class="fd"><span class="pdno"><label for="pd-no">病歷號</label><button class="lk" id="pdsee" type="button"></button></span><input data-f="no" id="pd-no" autocomplete="off" placeholder=" "></div>${tx('plan', '計畫名稱')}${tx('date', '量測日期', 'type="date"')}
      <div class="fd all"><label for="pd-site">部位</label><span class="pdsite">${seg('site', PD.SITES.map(x => [x, x]))}<input data-f="site" id="pd-site" autocomplete="off" placeholder="其他部位自己打"></span></div>
      ${tx('point', '量測點')}${tx('phantom', '假體')}${tx('by', '量測人員', 'list="p-insp"')}<label class="fd">覆核人員<select data-f="rev" id="pd-rev"></select></label><label class="fd pdmemo">備註<input data-f="memo" id="pd-memo" autocomplete="off" placeholder=" "></label></div></section>
    <section class="pan"><h2><b>儀器與修正</b><small>${M.proto}</small></h2>${kit(F)}
      <div class="facts">${pd.m === 'L1' ? `${fb('dd', '%dd(10)x')}<span>k<sub>Q</sub> <output data-o="kq"></output></span>${fb('pion', 'P<sub>ion</sub>')}${fb('ppol', 'P<sub>pol</sub>')}<span>CF <output data-o="cf"></output></span>${fb('sw', '固態水修正')}<label><input type="checkbox" id="pd-sw"> 除以固態水修正</label>` : `<span>${NG} <output data-o="fac"></output></span>${fb('c', 'C<sub>λ</sub>', 'L2')}`}<span>1 nC = <output data-o="k"></output> cGy</span></div>
      <p class="how">${pd.m === 'L1' ? `實測 = 讀數 × C<sub>tp</sub> × ${PEL} × CF ÷ 固態水修正。TPS 在假體 CT 上算的，請取消「除以固態水修正」。` : `實測 = 讀數 × C<sub>tp</sub> × ${PEL} × ${NG} × C<sub>λ</sub>。`}</p></section></div>`;
  }
  function drawPd() {
    const v = $('#v-pointdose'), n = PD.people(pdAll()).length, tb = (k, t, x = '') => `<button type="button" role="tab" data-pdtab="${k}" aria-selected="${pdTab === k}">${t}${x}</button>`;
    v.dataset.form = 'pd'; v.innerHTML = `<div class="pdt" role="tablist" aria-label="分頁">${tb('form', '量測')}${tb('list', '測過的名單', `<span id="pdn">${n || ''}</span>`)}</div>${pdTab === 'form' ? pdHtml() : pdListHtml()}`;
    if (pdTab === 'list') return paintList();
    load(v, pd); const c = $('#pd-sw'); if (c) c.checked = pd.sw === 'Y'; paintPd();
  }
  function paintPd() {
    pv = PD.run(pd, { cals: cals(), L1: Store.d.base.L1, L2: Store.d.base.L2 });
    const v = $('#v-pointdose'); paint(v, pd, pv, {}); marks(v, pd);
    $$('[data-bm]', v).forEach(x => { const [i, k] = x.dataset.bm.split('.'); x.textContent = pv.o.beams[i][k]; });
    $$('[data-sum]', v).forEach(x => { x.textContent = pv.o.sum[x.dataset.sum] || '—'; });
    $('#pderr').textContent = pv.o.sum.err ? pv.o.sum.err + '%' : '—';
    const r = $('#pdres'); r.textContent = { pass: '合格', fail: '不合格' }[pv.res] || ''; r.className = pv.res;
    Store.ls.set('pd', { m: pd.m, e: pd.e, phantom: pd.phantom, tol: pd.tol, sw: pd.sw, by: pd.by });   // 只記常用設定，不含病人資料
    paintSaved();
  }
  function paintSaved() {                      // 存檔狀態、測過幾次、按鈕
    const old = !!pd.id, d = pdDirty(), saved = old && !d, k = PD.same(pd.no), l = k ? pdAll().filter(x => x.id !== pd.id && PD.same(x.no) === k) : [];
    $('#pdsee').textContent = l.length ? `測過 ${l.length} 次` : '';
    const me = saved && PD.people(pdAll()).flatMap(p => p.rows).find(y => y.d.id === pd.id), s = $('.pdst'); s.textContent = saved ? `已存檔${me && me.of > 1 ? `，第 ${me.turn} 次` : ''}` : pdLoose() ? '還沒存檔' : ''; s.classList.toggle('fin', saved); s.classList.toggle('dr', !saved);
    $('#pdsave').hidden = saved; ['#pdagain', '#pdnext'].forEach(q => { $(q).hidden = !saved; }); $('#pddel').hidden = !old;
    const w = saved && pd.r && (pd.r.err !== pv.o.sum.err || pd.r.res !== pv.res); $('#pdwarn').hidden = !w;
    if (w) $('#pdwarn').textContent = `存檔時是 ${pd.r.err ? pd.r.err + '%' : '還沒算完'}，後來校正、基準值或係數有改，現在算出來是 ${pv.o.sum.err ? pv.o.sum.err + '%' : '算不出來'}。名單留的是存檔時的結果。`;
  }
  // how：next 量下一個點、again 同一點再打一次、new 換病人；沒給就是全新的一筆
  function newPd(how) {
    const d = PD.blank(today()), s = Store.ls.get('pd') || {}, o = pd;
    ['m', 'e', 'phantom', 'tol', 'sw', 'by'].forEach(k => { if (typeof s[k] === 'string') d[k] = s[k]; });
    if (!PD.MACH[d.m] || !PD.MACH[d.m].e.includes(d.e)) { d.m = 'L1'; d.e = '6X'; }
    if (how && o) {
      ['m', 'e', 'meter', 'chamber', 'Pu', 'rev'].forEach(k => { d[k] = o[k]; });
      if (!pdOld || o.date === d.date) ['date', 'T', 'P'].forEach(k => { d[k] = o[k]; });       // 打開以前的紀錄再打，就用今天的日期，溫度氣壓重填
      if (how !== 'new') { ['no', 'site', 'plan', 'phantom', 'tol', 'sw', 'by'].forEach(k => { d[k] = o[k]; }); d.point = how === 'again' ? o.point : PD.nextPoint(o.point); d.beams = o.beams.map(b => ({ ...PD.beam(b.n), tps: how === 'again' ? b.tps : '' })); }
    }
    pd = d; pdOld = false; pd0 = JSON.stringify(pd);
  }
  function savePd() {
    const lack = bare(pd.no) ? ['病歷號', '#pd-no'] : !pd.date ? ['量測日期', '#pd-date'] : null;
    if (lack) { $('.pdst').textContent = `先填${lack[0]}`; $(lack[1]).focus(); return; }
    const cur = pd.id && Store.d.pdose[pd.id], go = () => {
      ['no', 'site', 'plan', 'point', 'memo'].forEach(k => { pd[k] = String(pd[k] ?? '').trim(); }); pd.no = pd.no.normalize('NFKC');
      const now = Date.now(); if (!pd.id) { pd.id = 'P' + now.toString(36) + Math.random().toString(36).slice(2, 7); pd.born = now; }
      pd.at = now; pd.r = { dose: pv.o.sum.dose, tps: pv.o.sum.tps, err: pv.o.sum.err, res: pv.res }; pd0 = JSON.stringify(pd); Store.put('pdose', pd.id, pd);
      load($('#v-pointdose'), pd); paintPd(); $('#pdn').textContent = PD.people(pdAll()).length;
    };
    if (cur && (cur.at || 0) > (pd.at || 0)) return ask(`<h2>這筆在別台電腦改過</h2><p>照樣存的話，會蓋掉那邊改的內容。</p>${acts('照樣存')}`, go);
    go();
  }
  const pdAsk = fn => (pdLoose() ? ask(`<h2>這筆還沒存檔</h2><p>繼續的話，剛剛填的會不見。</p>${acts('不存，繼續', '回去存檔')}`, () => { setTimeout(fn); }) : fn());
  function openPd(k) {
    const x = Store.d.pdose[k]; if (!x) return; if (pd && pd.id === k && pdDirty()) { pdTab = 'form'; drawPd(); return; }      // 正在改的就是這筆
    pdAsk(() => { pd = { ...PD.blank(x.date), ...JSON.parse(JSON.stringify(x)) }; pd0 = JSON.stringify(pd); pdOld = true; pdTab = 'form'; drawPd(); scrollTo(0, 0); });
  }
  function pdKill(k) {                         // 表單和名單的刪除共用；刪的剛好是正在看的那筆，表單就換成空白的
    const x = Store.d.pdose[k]; if (!x) return;
    ask(`<h2>刪除這筆？</h2><p>${esc(ymd(x.date))}，病歷號 ${esc(x.no)}，${esc([x.site, x.point || '沒寫點'].filter(Boolean).join('，'))}。刪除後名單就看不到了。</p>${acts('刪除')}`, () => { Store.del('pdose', k); if (pd && pd.id === k) newPd('new'); if (pdTab === 'list') paintList(); else drawPd(); });
  }
  function pdIn() {                            // 雲端送來新的名單：正在打字的那一筆不動
    if (pd && pd.id && !pdDirty()) { const s = Store.d.pdose[pd.id]; if (!s) { pdOld = true; newPd('new'); if (tab === 'pointdose') drawPd(); } else if ((s.at || 0) > (pd.at || 0)) { pd = { ...PD.blank(s.date), ...JSON.parse(JSON.stringify(s)) }; pd0 = JSON.stringify(pd); if (tab === 'pointdose' && pdTab === 'form') drawPd(); } }
    if (tab !== 'pointdose' || !$('#pdn')) return; $('#pdn').textContent = PD.people(pdAll()).length || ''; if (pdTab === 'list') paintList(); else paintSaved();
  }

  /* ---------- 測過的名單 ---------- */
  const pdListHtml = () => `<section class="pan"><h2><b>測過的名單</b><small id="pdsum"></small></h2><input id="pdq" class="pdq" type="search" autocomplete="off" placeholder="打病歷號找" aria-label="用病歷號找" value="${esc(pdq)}"><div id="pdl"></div></section>`;
  function paintList() {
    const A = PD.people(pdAll()), q = PD.same(pdq), L = q ? A.filter(p => p.k.includes(q)) : A, md = d => ymd(d).slice(5).replace(/^0/, '').replace('.0', '.').replace('.', '/'), yr = p => p.last.date.slice(0, 4);
    const word = { pass: '合格', fail: '超出' }, row = (y, Y) => { const r = y.d.r || {}; return `<li><button type="button" data-pdo="${esc(y.d.id)}"><span>${y.d.date.slice(0, 4) === Y ? '' : esc(y.d.date.slice(0, 4)) + '/<wbr>'}${esc(md(y.d.date))}</span><b>${esc(y.d.point || '沒寫點')}${y.of > 1 ? `<i>第 ${y.turn} 次</i>` : ''}</b><span>${y.d.m} ${esc(y.d.e)}</span><span class="n">${r.err ? esc(r.err) + '%' : ''}</span><span class="${r.res || ''}">${word[r.res] || '還沒算完'}</span>${y.d.memo ? `<small>${esc(y.d.memo)}</small>` : ''}</button><button type="button" class="del" data-pdx="${esc(y.d.id)}" aria-label="刪除 ${esc(md(y.d.date))} ${esc(y.d.point || '')}">刪除</button></li>`; };
    const sum = p => [p.fail ? `<span class="fail">${p.fail} 筆超出</span>` : '', p.wait ? `<span>${p.wait} 筆還沒算完</span>` : '', !p.fail && !p.wait ? '<span class="pass">都合格</span>' : ''].join('');
    const one = p => `<details class="yr pp" data-pp="${esc(p.k)}"${pdOpen.has(p.k) || (q && L.length === 1) ? ' open' : ''}><summary><b>${esc(p.no)}</b><small>共 ${p.rows.length} 筆</small><small>最近 ${esc(md(p.last.date))}</small>${sum(p)}</summary>${p.parts.map(t => `<h3>${esc(t.site || '沒寫部位')}${t.plan ? `<small>計畫 ${esc(t.plan)}</small>` : ''}</h3><ul class="pdr">${t.rows.map(y => row(y, yr(p))).join('')}</ul>`).join('')}</details>`;
    const Y = [...new Set(L.map(yr))];
    $('#pdsum').textContent = A.length ? `${A.length} 人，${pdAll().length} 筆` : ''; $('#pdn').textContent = A.length || '';
    $('#pdl').innerHTML = !A.length ? '<p class="tip">還沒有存過。</p>' : !L.length ? '<p class="tip">沒有測過這個病歷號。</p>' : q ? L.map(one).join('') : Y.map((y, i) => `<details class="yr"${i ? '' : ' open'}><summary><b>${esc(y)} 年</b><small>${L.filter(p => yr(p) === y).length} 人</small></summary><div class="ppl">${L.filter(p => yr(p) === y).map(one).join('')}</div></details>`).join('');
  }

  /* ================= 校正與設定 ================= */
  const QN = { ndw: ND, nk: NG, pelec: PEL }, FOR = { ndw: ['L1', 'u1'], nk: ['L2', 'u2'], pelec: ['共用', 'u0'] };   // 用在哪一台，L1 藍、L2 綠
  // 儀器兩年送校一次：用現在這幾種係數裡最早的那天往後算；只有快到的才變色
  const due = d => `${+d.slice(0, 4) + 2}${d.slice(4)}`;
  function nextCal(l) {
    if (!l.length) return ''; const d = due(l.map(x => x.date).sort()[0]), t = today(), m = ymd(d.slice(0, 7));
    return t >= d ? `<small class="nxc">已過期 ${m}</small>` : t >= addM(d.slice(0, 7), -3) + d.slice(7) ? `<small class="nxc soon">快送校了，約 ${m}</small>` : `<small class="nxc">下次約 ${m}</small>`;
  }
  function drawCal() {
    const c = cals().sort((a, b) => (a.kind + a.sn + a.q < b.kind + b.sn + b.q ? -1 : a.kind + a.sn + a.q > b.kind + b.sn + b.q ? 1 : a.date < b.date ? 1 : -1));
    const cur = x => Calc.pick(c, x.sn, x.q, today()) === x, live = x => cur(x) && today() < due(x.date), kind = x => (x.kind === 'meter' ? '靜電計' : '游離腔'), OQ = ['ndw', 'nk', 'pelec'];
    const row = (x, head, on) => `<tr>${head}<td><span class="${on ? 'use ' + FOR[x.q][1] : ''}">${FOR[x.q][0]}</span></td><td>${QN[x.q]}</td><td>${esc(ymd(x.date))}</td><td><b class="${on ? 'v' + FOR[x.q][1] : ''}">${esc(x.q === 'nk' ? fix(Calc.ngas(num(x.v), num(x.aion)), 3) : fix(num(x.v), x.q === 'pelec' ? 4 : 3))}</b></td><td class="w">${x.q === 'nk' ? `${NK} ${esc(fix(num(x.v), 3))}，${AI} ${esc(x.aion)}` : x.q === 'pelec' ? esc([x.rng, x.other].filter(Boolean).join('；')) : ''}</td><td class="w">${esc(x.report || '')}</td><td class="w"><button class="del" type="button" data-delcal="${esc(x.id)}">刪除</button></td></tr>`;
    // 同一支儀器排一起，序號只寫一次；以前的放最下面
    const calBody = () => { const g = [...new Set(c.filter(live).map(x => x.sn))].map(sn => c.filter(x => x.sn === sn && live(x)).sort((a, b) => OQ.indexOf(a.q) - OQ.indexOf(b.q))).sort((a, b) => (a[0].kind === b[0].kind ? (nick(b[0].sn).startsWith('新') ? 1 : 0) - (nick(a[0].sn).startsWith('新') ? 1 : 0) : a[0].kind === 'meter' ? 1 : -1)), past = c.filter(x => !live(x));
      return g.map(l => `<tbody class="own">${l.map((x, i) => row(x, i ? '' : `<td class="w" rowspan="${l.length}">${kind(x)}</td><td rowspan="${l.length}"><b class="sn">${esc(x.sn)}</b><small>${esc(nick(x.sn))}${esc(String(x.model || '').replace(/^PTW (?=UNIDOS)/, ''))}</small></td>`, 1)).join('')}</tbody>`).join('') + (past.length ? `<tbody class="cold"><tr class="was"><td colspan="9">以前的</td></tr>${past.map(x => row(x, `<td class="w">${kind(x)}</td><td>${esc(x.sn)}</td>`)).join('')}</tbody>` : ''); };
    const inst = [...new Map(c.map(x => [x.sn, x])).values()].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'meter' ? -1 : 1));
    const log = [];
    [['L1', BASES.L1], ['L2', BASES.L2], ['L1Y', BASES.L1Y], ['L2Y', BASES.L2Y]].forEach(([d, B]) => Object.keys(B).forEach(k => ((Store.d.base[d] || {})[k] || []).forEach(x => { if (x.at) log.push({ ...x, n: B[k][0] }); })));
    log.sort((a, b) => b.at - a.at);
    const o = org(), f = (k, t, x = '') => `<label class="fd">${t}<input data-org="${k}" id="org-${k}" autocomplete="off" ${x}></label>`;
    $('#v-calibration').innerHTML = `
    ${c.length ? `<section class="pan"><h2><b>儀器送校</b><small>送校中的儀器選不到，用「新增校正」填入新報告後自動恢復</small></h2>${inst.map(x => { const w = out1(x.sn); return `<div class="line"><span>${esc(nick(x.sn))}<b>${esc(x.sn)}</b> <i>${x.kind === 'meter' ? '靜電計' : '游離腔'}</i>${w.length ? `<small class="away">送校中，等 ${w.map(q => ({ ndw: 'ND,W', nk: 'NK', pelec: '係數' })[q]).join('、')} 報告</small>` : nextCal(c.filter(y => y.sn === x.sn && cur(y)))}</span><button class="btn sm" type="button" data-away="${esc(x.sn)}">${w.length ? '取消送校' : '送校'}</button></div>`; }).join('')}</section>` : ''}
    <section class="pan"><h2><b>校正紀錄</b><small>報告會用檢查日期當天或之前最近的一筆，舊報告不會跟著變</small><button class="btn main sm" id="addcal" type="button">新增校正</button></h2>
      ${c.length ? `<div class="scroll"><table class="plain calt"><colgroup><col class="w" style="width:84px"><col class="c1"><col class="c2"><col class="c3"><col class="c4"><col class="c5"><col class="w"><col class="w" style="width:126px"><col class="w" style="width:62px"></colgroup><thead><tr><th class="w">種類</th><th>儀器</th><th>用在</th><th>係數</th><th>校正日期</th><th>數值</th><th class="w">其他</th><th class="w">報告編號</th><th class="w"></th></tr></thead>${calBody()}</table></div>` : '<p>還沒有校正紀錄。按「新增校正」把校正報告上的數字填進來，月報和 Point dose 才能計算。</p>'}</section>
    <section class="pan"><h2><b>基準值異動</b><small>按綠色數字修改，或在維修後檢測、年度品保設為新基準</small></h2>
      ${log.length ? `<div class="scroll"><table class="plain" style="min-width:640px"><colgroup><col style="width:120px"><col><col style="width:90px"><col style="width:90px"><col></colgroup><thead><tr><th>開始使用</th><th>項目</th><th>原本</th><th>改成</th><th>原因</th></tr></thead><tbody>${log.map(x => `<tr><td>${esc(ymd(x.from))}</td><td>${esc(x.n)}</td><td>${esc(x.old)}</td><td><b>${esc(x.v)}</b></td><td>${esc([x.src && `${ymd(x.day)} ${x.src}`, x.why].filter(Boolean).join('，'))}</td></tr>`).join('')}</tbody></table></div>` : '<p>還沒有改過。</p>'}</section>
    <section class="pan"><h2><b>報告抬頭與人員</b></h2><div class="flds">${f('hospital', '醫院')}${f('dept', '科別')}<label class="fd all">檢查人員（用頓號分開）<input data-org="insps" id="org-insps" autocomplete="off"></label><label class="fd all">覆核人員（用頓號分開）<input data-org="revs" id="org-revs" autocomplete="off"></label></div></section>`;
    $$('[data-org]').forEach(x => { x.value = /^(insps|revs)$/.test(x.dataset.org) ? ppl(x.dataset.org).join('、') : o[x.dataset.org] || ''; });
  }

  /* ================= 使用說明：首頁右上角 ================= */
  const HELP = [['每月例行', '填<b>月報</b>，出 PDF。在「歷次」看每個月的變化。'],
    ['輪值', '月報按「完成存檔」就會自動打勾，備份做好自己勾。要換班：按<b>整年</b>，再按<b>換班</b>點兩個名字對調；直接點一個名字可以換成別人。有人離開、新的人接手，按<b>換人</b>一次換好。'],
    ['架了水箱', '架了水箱做校驗，不管有沒有調機，<b>一律重測 2D array</b>，填當天的月報。'],
    ['年度校驗', '<b>1.</b> 水箱量完填<b>年度</b>，有調機就勾能量，按「完成存檔」。<br><b>2.</b> 撤掉水箱，重測全部能量的 2D array，按「下一步」填當天的<b>月報</b>。兩份都出 PDF。'],
    ['換基準', '月報「平坦對稱」頁最下面的<b>設為新基準</b>：年度有調的能量會先勾好，當天就用新的；沒勾的照原本的比。D100、R80 在年度換。'],
    ['機器修好後', '開<b>檢測</b>，只測有勾的項目。要換基準在「比較與基準」勾，按「完成存檔」才會換。檢測不出 PDF。'],
    ['只調機', '基準沒換也要記：在當次報告的<b>這次有調機</b>選「有」，「歷次」會標出來。'],
    ['存檔', '數字會自動存，做完按<b>完成存檔</b>。L1、L2 的 PDF 要按<b>下載 PDF</b> 才會存上雲端。'],
    ['Point dose', '填病歷號、部位、計畫和量測點，按<b>存檔</b>。「測過的名單」可以用病歷號找，點進去能再改。'],
    ['改舊資料', '打開<b>原本那份</b>改，再完成存檔、下載 PDF，新的會蓋掉舊的。不要另外開新的。']];
  function showHelp() { ask(`<h2>使用說明</h2><dl class="help">${HELP.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl><div class="row"><button class="btn main" type="button" data-no>知道了</button></div>`, () => {}); }

  /* ================= 對話框 ================= */
  const dlg = $('#dlg');
  function ask(html, onOk) {                   // onOk 回傳 false 表示先不關
    dlg.innerHTML = `<form method="dialog">${html}</form>`; dlg.showModal();
    const f = dlg.querySelector('form');
    f.onsubmit = e => { e.preventDefault(); if (onOk(f) !== false) dlg.close(); };
    f.querySelector('[data-no]').onclick = () => dlg.close();
    return f;
  }
  const acts = (t, no = '取消') => `<div class="row"><button class="btn" type="button" data-no>${no}</button><button class="btn main">${t}</button></div>`;

  function editBase(doc, k) {
    if (mon() && isMo(rk) && doc === mk && nbPicks(rep, vm).some(x => x.k === k)) return alertBox('這格是這次的新基準', '要改就改量測值，或到「平坦對稱」頁最下面取消勾選「設為新基準」。');
    const st = tab === 'pointdose' ? pd : rep, [n, d] = BASES[doc][k], date = st.date || today();
    const cur = Calc.base(Store.d.base[doc], k, date), old = cur ? cur.v : '';
    const f = ask(`<h2>${esc(n)}</h2><p>目前是 <b>${esc(old === '' ? '沒有設定' : old)}</b>。改了以後，${esc(ymd(date))} 起的報告都用新的值。</p>
      <label class="fd">新的值<input id="bv" autocomplete="off" ${d === null ? '' : 'inputmode="decimal"'}></label><label class="fd">原因<input id="bw" autocomplete="off" placeholder="會寫進分析及評估"></label><p class="bad" id="be"></p>${acts('儲存')}`, () => {
      const v = $('#bv').value.trim(), w = $('#bw').value.trim();
      if (d !== null && !ok(num(v))) { $('#be').textContent = '請填數字。'; return false; }
      if (!w) { $('#be').textContent = '請填原因。'; return false; }
      const b = { ...(Store.d.base[doc] || {}) }, a = (b[k] || []).slice(), same = a.find(x => x.from === date && x.at && !x.src), nv = d === null ? v : num(v);
      const first = same ? same.old : old, rest = a.filter(x => x !== same);
      b[k] = String(nv) === String(first) ? rest : [...rest, { v: nv, from: date, why: w, old: first, rid: mon() ? rep.id : '', at: Date.now() }];
      Store.put('base', doc, b); Store.ls.set('why', w); refresh();
      if (mon()) touch();
    });
    f.querySelector('#bw').value = Store.ls.get('why') || ''; $('#bv').focus();
  }

  function addCal() {
    const sn = [...new Set(cals().map(c => c.sn))];
    ask(`<h2>新增校正</h2><label class="fd">校正報告上的係數<select id="cq"><option value="ndw">游離腔，水吸收劑量 ND,W（L1 用）</option><option value="nk">游離腔，空氣克馬 NK（L2 用）</option><option value="pelec">靜電計係數</option></select></label>
      <div class="flds"><label class="fd">序號<input id="cs" list="sns" autocomplete="off"></label><label class="fd">型號<input id="cm" autocomplete="off" placeholder="填序號會自動帶出"></label><label class="fd">校正日期<input type="date" id="cd"></label><label class="fd"><span id="cvl"></span><input id="cv" inputmode="decimal" autocomplete="off"></label>
      <label class="fd" id="cal"><span>${AI}</span><input id="ca" inputmode="decimal" autocomplete="off"></label><label class="fd" id="crl">量程<input id="cr" autocomplete="off" value="10 nC"></label><label class="fd">報告編號<input id="cn" autocomplete="off"></label></div>
      <datalist id="sns">${sn.map(s => `<option value="${esc(s)}">`).join('')}</datalist><p id="cp" class="tip"></p><p class="bad" id="ce"></p>${acts('儲存')}`, () => {
      const q = $('#cq').value, v = num($('#cv').value), s = $('#cs').value.trim().replace(/^0+(?=\d)/, ''), dt = $('#cd').value, ai = num($('#ca').value), err = t => { $('#ce').textContent = t; return false; };
      if (!s) return err('請填序號。'); if (!dt) return err('請填校正日期。'); if (!ok(v)) return err('請填係數。'); if (q === 'nk' && !ok(ai)) return err('請填 Aion，在同一份校正報告的第 1 頁。');
      const [lo, hi] = { ndw: [4.5, 6.5], nk: [4, 6], pelec: [.9, 1.1] }[q]; if (v < lo || v > hi) return err(`數字超出常見範圍，請確認單位。例如 ${q === 'pelec' ? '1.0225' : '5.398 × 10⁷ Gy/C 填 5.398'}。`);
      const id = `${s}-${q}-${dt}`, x = { id, sn: s, kind: q === 'pelec' ? 'meter' : 'chamber', model: $('#cm').value.trim(), q, date: dt, v, report: $('#cn').value.trim() };
      if (q === 'nk') x.aion = ai; if (q === 'pelec') x.rng = $('#cr').value.trim();
      Store.put('cal', id, x); if (out1(s).includes(q)) setOut(s, out1(s).filter(k => k !== q)); refresh();
    });
    const sync = () => { const q = $('#cq').value; $('#cvl').innerHTML = q === 'pelec' ? '係數' : `${q === 'nk' ? NK : ND} (10⁷ Gy/C)`; $('#cal').hidden = q !== 'nk'; $('#crl').hidden = q !== 'pelec';
      const v = num($('#cv').value), a = num($('#ca').value); $('#cp').innerHTML = q === 'nk' && ok(v) && ok(a) ? `換算 ${NG} = ${fix(Calc.ngas(v, a), 3)} cGy/nC` : '';
      const m = cals().find(c => c.sn === $('#cs').value.trim().replace(/^0+(?=\d)/, '')); if (m && !$('#cm').value) $('#cm').value = m.model; };
    dlg.querySelector('form').oninput = sync; sync();
  }

  /* ================= 產生 PDF ================= */
  const cache = {}; let libs = null;
  async function bytes(url, say) {             // 邊下載邊回報進度
    if (cache[url]) return cache[url];
    const r = await fetch(url); if (!r.ok) throw new Error(url);
    const rd = r.body.getReader(), a = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; a.push(value); n += value.length; if (n > 3e5) say(`下載字型 ${(n / 1048576).toFixed(1)} MB…`); }
    const b = new Uint8Array(n); let p = 0; a.forEach(x => { b.set(x, p); p += x.length; }); return (cache[url] = b);
  }
  const script = src => new Promise((y, n) => { const s = document.createElement('script'); s.src = new URL('../lib/' + src, HERE).href; s.onload = y; s.onerror = n; document.head.append(s); });
  async function env(say) {
    if (!libs) libs = Promise.all([script('pdf-lib.min.js'), script('fontkit.umd.min.js')]).catch(e => { libs = null; throw e; });
    await libs;
    return { forms: window.FORMS, PDFLib: window.PDFLib, fontkit: window.fontkit, load: n => bytes(new URL('../fonts/' + n, HERE).href, say) };
  }

  function wantPdf(k) {
    if (k === 'mo') {
      if (fx) return; saveNow(); if (rep.draft) return finish(() => make(k)); const { go, l } = lacks();
      if (l.length || go.length) return ask(`<h2>還有這些沒完成</h2><ul>${go.join('')}${l.map(t => `<li>${esc(t)}</li>`).join('')}</ul>${acts('照樣產生', '回去填')}`, () => { setTimeout(() => make(k)); });
    }
    return make(k);
  }

  let made = null;
  async function make(k) {
    const btn = $$(`[data-pdf="${k}"]`), say = t => btn.forEach(b => { b.textContent = t; });
    btn.forEach(b => { b.disabled = true; }); say('準備中…');
    try {
      const en = await env(say); let r, name;
      say('產生中…');
      if (k === 'mo') {
        const b = pickBa(), at = [];
        M.E.forEach(e => { const c = mccOf(e); if (!b[e] && c) at.push({ draw: MCC.page(c, c.file, `${mk}　${ymd(rep.date)}`) }); if (b[e]) ['X', 'Y'].forEach(a => { const p = b[e].cur[a]; if (p) at.push({ bytes: A.files[p.fi].bytes, pages: [p.i] }); }); });
        lfPages().forEach(p => at.push({ bytes: A.files[p.fi].bytes, pages: [p.i] }));
        others().forEach(f => at.push({ bytes: f.bytes, pages: Array.from({ length: f.pages[0].n }, (_, i) => i) }));
        r = await PdfOut.monthly(rep, vm, org(), en, group(at)); name = `${rep.date.slice(2).replace(/-/g, '')}_${isY(mk) ? mac() + '_annual' : mk + '_monthly'}.pdf`;
      }
      made = { k, name, bytes: r.bytes }; await preview(r);
      if (r.lost.length) alertBox('有字印不出來', `字型裡沒有這些字：${r.lost.join('、')}，PDF 上會印成〓。`);
    } catch (e) { console.error(e); alertBox('PDF 沒有產生', '請確認網路有連線，再按一次。填好的資料都還在。'); }
    btn.forEach(b => { b.disabled = false; }); say('產生 PDF');
  }
  function group(a) {                          // 同一個檔案連續的頁一起複製，PDF 比較小
    const o = []; a.forEach(x => { const l = o[o.length - 1]; if (x.draw) o.push(x); else if (l && l.bytes && l.bytes === x.bytes) l.pages.push(...x.pages); else o.push({ bytes: x.bytes, pages: [...x.pages] }); }); return o;
  }
  const alertBox = (t, m) => { ask(`<h2>${esc(t)}</h2><p>${esc(m)}</p><div class="row"><button class="btn main" type="button" data-no>知道了</button></div>`, () => {}); };

  let seen = 0;
  async function preview(r) {
    const box = $('#pages'), me = ++seen; box.innerHTML = ''; $('#pvname').textContent = `${made.name}，共 ${r.pages} 頁`; $('#pvsave').textContent = '下載 PDF';
    $('#pv').showModal();
    const lib = await getPdfjs(), doc = await lib.getDocument({ data: made.bytes.slice(0), isEvalSupported: false }).promise, w = Math.min(box.clientWidth - 28, 840);
    for (let i = 1; i <= doc.numPages && me === seen; i++) {
      const p = await doc.getPage(i), s = w / p.getViewport({ scale: 1 }).width, vp = p.getViewport({ scale: s * Math.min(2, (window.devicePixelRatio || 1) * 1.25) }), c = document.createElement('canvas');
      c.width = vp.width; c.height = vp.height; c.style.width = w + 'px'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', `第 ${i} 頁`); box.append(c);
      await p.render({ canvasContext: c.getContext('2d'), canvas: c, viewport: vp }).promise;
    }
  }
  async function give(name, bytes, type) {
    const blob = new Blob([bytes], { type });
    if (DL) return DL.save({ filename: name, data: blob });
    if (navigator.standalone && navigator.canShare) {   // 從 iPhone 桌面圖示打開時，用分享選單存檔
      const f = new File([blob], name, { type }); if (navigator.canShare({ files: [f] })) { try { return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') throw Object.assign(new Error('declined'), { code: 'declined' }); } }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  }
  async function saveFile() {
    const b = $('#pvsave');
    try {
      await give(made.name, made.bytes, 'application/pdf');
      b.textContent = '已下載';
      if (made.k === 'mo') { rep.done = Date.now(); rep.at = Date.now(); changed = true; saveNow(); keepPdf(rep.id, made); }
    } catch (e) { b.textContent = e && e.code === 'declined' ? '下載 PDF' : '沒有下載成功，再按一次'; }
  }

  // 下載過的月報也存一份到雲端，之後在首頁就能再拿
  async function keepPdf(id, m) {
    if (!window.Cloud) return;
    try { await Cloud.files.savePdf(id, m.bytes); const s = Store.d.reports[id]; if (!s) return; const v = { at: Date.now(), name: m.name }; if (rep && rep.id === id) rep.pdf = v; Store.put('reports', id, { ...s, pdf: v }); } catch (e) { console.error(e); alertBox('PDF 已下載，但沒有存到雲端', '網路恢復後，再按一次「下載 PDF」就會補存。'); }
  }

  /* ================= 首頁 ================= */
  const CT = CTD.DEF, NM = m => NAME[m] || (CT[m] && CT[m].name), YR = { L1Y: 'L1 年度', L2Y: 'L2 年度', CTY: 'CT 年保', BY: 'Brachy 年保' };
  const full = r => merge(MODS[r.m].blank(r.id, ''), JSON.parse(JSON.stringify(r))), calc = r => MODS[r.m].run(full(r), ctxOf(r));
  const every = () => Object.values(Store.d.reports).filter(x => NM(x.m) || YR[x.m]).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.at || 0) - (a.at || 0)));
  const nameOf = (m, r) => (r && isFix(m) ? titleOf(r) : NM(m) || YR[m]), stale = r => r.pdf && !r.ext && (r.at || 0) - r.pdf.at > 5000;
  function state(r) {
    if (r.ext) return { pct: 100, cls: 'pass', t: '已存 PDF' };
    if (CT[r.m] && r.fin) return { pct: 100, cls: r.ov === '合格' ? 'pass' : 'fail', t: `已完成${r.left ? `，有 ${r.left} 格沒填` : `，${r.ov}`}` };
    if (CT[r.m] && r.draft) return { pct: r.left ? Math.max(5, 95 - r.left * 3) : 95, cls: '', t: r.left ? `暫存，還有 ${r.left} 格` : '填完了，還沒完成存檔' };
    if (CT[r.m]) return { pct: r.left ? Math.max(5, 100 - r.left * 3) : 100, cls: r.left ? '' : r.ov === '合格' ? 'pass' : 'fail', t: r.left ? `還有 ${r.left} 格` : r.ov };
    const v = calc(r), all = MODS[r.m].run(MODS[r.m].blank('', r.date), ctxOf(r)).left || 1;
    if (isFix(r.m)) { const n = nbCount(r), w = [n && `換了 ${n} 個基準`, r.why].filter(Boolean).join('，'); return { pct: r.fin ? 100 : 50, cls: v.total === 'fail' ? 'fail' : r.fin ? 'pass' : '', t: `${r.fin ? '已完成' : '暫存'}${v.total === 'fail' ? '，有項目超出' : ''}${w ? '，' + w : ''}` }; }
    if (r.fin) return { pct: 100, cls: v.total === 'fail' ? 'fail' : 'pass', t: v.total === 'fail' ? '有項目不合格' : `已完成${v.left ? `，有 ${v.left} 格沒填` : ''}${r.done ? '，已出 PDF' : ''}${lack2D(r) ? '，還差 2D array' : ''}` };
    if (r.draft) return { pct: Math.min(95, Math.round(Math.max(0, 1 - v.left / all) * 100)), cls: v.total === 'fail' ? 'fail' : '', t: v.total === 'fail' ? '暫存，有項目不合格' : v.left ? `暫存，還有 ${v.left} 格` : '填完了，還沒完成存檔' };
    return { pct: Math.round(Math.max(0, 1 - v.left / all) * 100), cls: v.total, t: v.total === 'fail' ? '有項目不合格' : v.left ? `還有 ${v.left} 格` : r.done ? '合格，已出 PDF' : fin(r) ? '已完成' : '填完了，還沒完成存檔' };
  }
  /* 年保什麼時候做：預設是上次再加一年，可以自己改 */
  const moN = s => { const [y, m] = s.split('-').map(Number); return y * 12 + m - 1; }, addM = (s, n) => { const t = moN(s) + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; }, ymT = s => `${s.slice(0, 4)} 年 ${+s.slice(5)} 月`;
  function plans() {
    const P = Store.d.conf.plan || {}, now = today().slice(0, 7);
    return Object.keys(YR).map(m => {
      const l = every().filter(r => r.m === m).map(r => [r, state(r)]), last = (l.find(x => fin(x[0])) || [])[0], open = l.find(x => !fin(x[0]) && (!last || x[0].date > last.date));
      const lm = last ? last.date.slice(0, 7) : '', due = P[m] && P[m] > lm ? P[m] : lm ? addM(lm, 12) : '', g = due ? moN(due) - moN(now) : NaN;
      return { m, last, open: open && open[0], ot: open && open[1].t, due, hot: g <= 2, t: !due ? '還沒設定' : g < 0 ? `過了 ${-g} 個月` : g === 0 ? '這個月要做' : `還有 ${g} 個月` };
    });
  }
  /* ---------- 輪值：名字都在雲端，規則在 rota.js ---------- */
  const ROLEOF = { L1: 'L1', L2: 'L2', CTM: 'B', BM: 'B' }, YRK = { L1Y: 'L1Y', L2Y: 'L2Y', CTY: 'CB', BY: 'CB' }, YN = { L2Y: 'L2', L1Y: 'L1', BY: '近接', CTY: 'CT Sim' };
  // 做完了沒：按過完成存檔的；整理進來的舊報告（編號是日期）和以前出過 PDF 的也算
  const fin = r => !!(r.ext || r.fin || (!r.draft && (r.old || r.done || (CT[r.m] && r.left === 0) || /-20\d{4}(\d\d)?$/.test(r.id)))), isMe = n => { const a = ((window.Cloud && Cloud.me && Cloud.me.name) || '').replace(/\s/g, ''); return !!a && !!n && (a === n || a.endsWith(Rota.short(n))); };
  const who = n => `<span class="${isMe(n) ? 'me' : 'nme'}">${esc(Rota.short(n))}</span>`, SW = '<small class="sw">換</small>', TK = '<b class="tk1" role="img" aria-label="完成">✓</b>';
  const conf = l => l.forEach(([k, v]) => (v ? Store.put('conf', k, v) : Store.del('conf', k)));
  let ry = 0, rsw = null, rmsg = null;          // ry 是整年表看哪一年；rsw 是換班中先點的那一格（'' 是還沒點）；rmsg 是剛換好的那兩格，或剛換的人
  // 年校整理是誰：那項做完了就看做的那個月，還沒做完就看年底接手的人
  const yrDone = (y, k) => { const l = { L1Y: ['L1Y'], L2Y: ['L2Y'], CB: ['CTY', 'BY'] }[k].map(m => every().find(r => r.m === m && fin(r) && (r.date || '').slice(0, 4) === String(y))); return l.every(Boolean) ? l.map(r => r.date.slice(0, 7)).sort().pop() : ''; };
  const yrWho = (b, k) => (b && b.yr && b.yr[k] ? Rota.now(Store.d.conf, b.yr[k], Rota.yrYm(b.y, yrDone(b.y, k))) : '');
  function didIt(ym, role) {                   // 月報完成存檔就算做完；近接、CT、備份三樣都要
    const b = Store.d.conf['rota-' + ym.slice(0, 4)], has = m => every().some(r => r.m === m && (r.date || '').slice(0, 7) === ym && fin(r));
    return !!(b && b.pd >= +ym.slice(5)) || (role === 'B' ? has('CTM') && has('BM') && !!Store.d.conf['rbk-' + ym] : has(role));
  }
  const bkOk = ym => { const b = Store.d.conf['rota-' + ym.slice(0, 4)]; return !!Store.d.conf['rbk-' + ym] || !!(b && b.pd >= +ym.slice(5)); };
  const toOk = now => { const y = +now.slice(0, 4), l = [y, ...(+now.slice(5, 7) === 12 ? [y + 1] : [])]; return l.find(n => { const b = Rota.year(Store.d.conf, n); return b && !b.ok; }); };   // 12 月要看過明年的
  function rotaCard(ym) {
    if (!Rota.year(Store.d.conf, +ym.slice(0, 4))) return ''; const l = [0, 1, 2].map(i => Rota.add(ym, i)), n = toOk(ym), b = Rota.back(ym).replace('-', '/');
    const td = (m, r) => { const c = Rota.at(Store.d.conf, m, r); return `<td>${c ? `${who(c.n)}${c.n === c.was ? '' : SW}${didIt(m, r) ? TK : ''}` : ''}</td>`; };
    return `<section class="pan rota"><h2><b>輪值</b><button class="btn sm" type="button" data-rota="${ym.slice(0, 4)}">整年</button></h2><table><colgroup><col class="r0"><col><col><col class="r3"></colgroup><thead><tr><th></th><th>L1</th><th>L2</th><th>近接、CT、備份</th></tr></thead><tbody>${l.map((m, i) => `<tr${i ? '' : ' class="now"'}><th scope="row">${+m.slice(5)} 月</th>${['L1', 'L2', 'B'].map(r => td(m, r)).join('')}</tr>`).join('')}</tbody></table>
      <p class="rfoot"><label><input type="checkbox" data-rbk="${ym}"${bkOk(ym) ? ' checked' : ''}>${b} 的資料備份好了</label>${n ? `<span class="rnew">${n} 年輪值排好了，看過再確定<button class="btn sm" type="button" data-rota="${n}">去看</button></span>` : ''}</p></section>`;
  }
  function drawRota() {
    const C = Store.d.conf, now = today().slice(0, 7), saved = Object.keys(C).filter(k => /^rota-\d{4}$/.test(k)).map(k => +k.slice(5)).sort(), top = saved[saved.length - 1], ys = !top ? [] : top <= +now.slice(0, 4) && (now.slice(5) >= '11' || top < +now.slice(0, 4)) ? [...saved, top + 1] : saved;
    if (!ys.length) { $('#v-rota').innerHTML = '<section class="pan"><p>還沒有輪值表。</p></section>'; return; }
    if (!ys.includes(ry)) ry = ys.includes(+now.slice(0, 4)) ? +now.slice(0, 4) : ys[ys.length - 1];
    const b = Rota.year(C, ry), Y = plans(), ym = i => `${ry}-${String(i + 1).padStart(2, '0')}`, on = rsw !== null;
    const nm = k => { const [m, r] = k.split('.'), c = Rota.at(C, m, r), g = Array.isArray(rmsg) && rmsg.includes(k); return `<td class="${g ? 'got' : ''}"><button type="button" class="rn${rsw === k ? ' pick' : ''}" data-rn="${k}" aria-label="${Rota.cell(k).t}，${esc(c.n)}">${who(c.n)}${c.n === c.was ? '' : SW}</button><span class="ph">${didIt(m, r) ? TK : ''}</span></td>`; }, dn = (m, r) => `<td class="dk">${didIt(m, r) ? TK : ''}</td>`;
    const yn = m => { const l = ['L2Y', 'L1Y', 'BY', 'CTY'].filter(k => { const f = every().filter(r => r.m === k && fin(r) && (r.date || '').slice(0, 4) === String(ry)); return f.length ? f.some(r => r.date.slice(0, 7) === m) : (Y.find(y => y.m === k) || {}).due === m; }).map(k => YN[k]); return l.length ? l.join('、') + ' 年校' : ''; };
    const rows = b.m.map((_, i) => { const m = ym(i), k = Rota.back(m).replace('-', '/'); return `<tr class="${m === now ? 'now' : ''}"><th scope="row">${i + 1} 月</th>${nm(m + '.L2')}${dn(m, 'L2')}${nm(m + '.B')}<td class="bk"><label><input type="checkbox" data-rbk="${m}"${bkOk(m) ? ' checked' : ''}${b.pd >= i + 1 ? ' disabled' : ''} aria-label="${k} 的資料備份好了">${k}</label></td>${dn(m, 'B')}${nm(m + '.L1')}${dn(m, 'L1')}<td class="dk">${yn(m)}</td></tr>`; }).join('');
    const notes = b.m.map((_, i) => [i + 1, yn(ym(i))]).filter(x => x[1]).map(([i, t]) => `${i} 月 ${t}`).join('，');
    $('#v-rota').innerHTML = `<div class="row rh"><h2>輪值</h2><select data-ry aria-label="年度">${ys.map(y => `<option${y === ry ? ' selected' : ''} value="${y}">${y} 年</option>`).join('')}</select><span class="grow"></span><button class="btn${on ? ' hot' : ''}" type="button" id="rswap" aria-pressed="${on}">${on ? '不換了' : '換班'}</button><button class="btn" type="button" id="rman">換人</button><button class="btn" type="button" id="rprint">列印</button></div>
      ${b.ok ? '' : `<div class="warn nx rok"><span>${ry} 年照順序排好了，年校整理也請看一下。要改就點名字。</span><button class="btn main sm" type="button" id="rok">確定</button></div>`}
      ${on ? `<p class="warn rmsg" role="status">${rsw ? `選了 ${Rota.cell(rsw).t}，再點要對調的名字` : '點要對調的兩個名字，不同月份也可以'}</p>` : rmsg ? `<div class="warn nx rmsg" role="status"><span>${Array.isArray(rmsg) ? '對調好了，之後的輪值不變' : rmsg.t}</span><button class="btn sm" type="button" id="rback">換回來</button></div>` : ''}
      <section class="pan sheet${on ? ' picking' : ''}"><h1>${ry} 年計畫室年度工作分配表</h1><table class="rt"><colgroup><col class="a"><col class="b"><col class="c dk"><col class="b"><col class="d"><col class="c dk"><col class="b"><col class="c dk"><col class="e dk"></colgroup>
      <thead><tr><th>月份</th><th>L2</th><th class="dk">完成</th><th colspan="2">近接 / CT Sim / 備份</th><th class="dk">完成</th><th>L1 Edge</th><th class="dk">完成</th><th class="dk">備註</th></tr></thead><tbody>${rows}</tbody></table>
      <ol><li>Daily QA 覆核上個月的</li><li>紙本、電子檔歸檔</li><li>年校整理：${['L2Y', 'CB', 'L1Y'].map(k => `<span class="yr1">${Rota.YT[k]} <button type="button" class="rn" data-ryr="${k}">${who(yrWho(b, k))}</button></span>`).join('、')}</li></ol>${notes ? `<p class="ph rnote">${notes}</p>` : ''}</section>`;
  }
  // 可以選的人：檢查人員加上那個月在輪的，已經被接手的不列
  const folks = (ym, ...a) => { const C = Store.d.conf, on = Rota.crew(C, ym); return [...new Set([...on, ...ppl('insps').filter(n => Rota.now(C, n, ym) === n), ...a].filter(Boolean))]; };
  function manAsk() {                          // 換人：從哪個月起，誰的位子由誰接
    const C = Store.d.conf, now = today().slice(0, 7), y0 = +now.slice(0, 4), top = Math.max(ry, y0, ...Object.keys(C).filter(k => /^rota-\d{4}$/.test(k)).map(k => +k.slice(5))), ms = []; for (let m = `${Math.min(y0, ry)}-01`; +m.slice(0, 4) <= top; m = Rota.add(m, 1)) if (Rota.year(C, +m.slice(0, 4))) ms.push(m);
    const first = ry === y0 ? (Rota.add(now, 1) > ms[ms.length - 1] ? now : Rota.add(now, 1)) : `${ry}-01`, old = Rota.changes(C).slice(-3), sh = n => esc(Rota.short(n)), sp = n => (/^[ -~]/.test(n) ? ' ' : '') + sh(n), opt = (l, v) => l.map(x => `<option value="${esc(x)}"${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('');
    const f = ask(`<h2>換人</h2><p>有人離開、新的人接手時用。只換一個月就直接點表上的名字。</p><div class="flds man"><label class="fd">從哪個月起<select id="hf">${ms.map(m => `<option value="${m}"${m === first ? ' selected' : ''}>${ymT(m)}</option>`).join('')}</select></label><label class="fd">原本的人<select id="ho"></select></label><label class="fd">接手的人<select id="hn"></select></label><label class="fd" id="hxl">新的人姓名<input id="hx" autocomplete="off"></label></div><p id="hs" class="warn" role="status"></p><p class="bad" id="he"></p>${old.length ? `<div class="hold">${old.map(c => `<div class="line"><span>${ymT(c.f)}起 ${sh(c.o)}換成${sp(c.n)}</span><button class="btn sm" type="button" data-unman="${esc(c.id)}">取消</button></div>`).join('')}</div>` : ''}${acts('換好', '關閉')}`, () => {
      const [m, o, n] = val(); if (!n) { $('#he').textContent = '請填新的人姓名。'; return false; } if (n === o) { $('#he').textContent = '兩個是同一個人。'; return false; }
      const c = Rota.change(o, n, m); conf([c]); rmsg = { id: c[0], t: `${ymT(m)}起，${sh(o)}都換成${sp(n)}了` }; rsw = null; ry = +m.slice(0, 4); drawRota();
    });
    const val = () => [$('#hf').value, $('#ho').value, $('#hn').value || $('#hx').value.replace(/\s+/g, ' ').trim()];
    const lists = () => { const m = $('#hf').value, on = Rota.crew(C, m), o = on.includes($('#ho').value) ? $('#ho').value : on[0], v = $('#hn').value; $('#ho').innerHTML = opt(on, o);
      const l = folks(m).filter(n => n !== o).sort((a, b) => on.includes(a) - on.includes(b)), un = l.filter(n => !on.includes(n)); $('#hn').innerHTML = `${opt(l, l.includes(v) ? v : un[0])}<option value=""${(l.includes(v) || un[0]) && v !== '' ? '' : ' selected'}>新的人…</option>`; };
    const say = () => { const [m, o, n] = val(), i = Rota.impact(C, o, m, yrDone), w = n ? sp(n) : '新的人'; $('#hxl').hidden = $('#hn').value !== ''; $('#he').textContent = '';
      $('#hs').innerHTML = `${sh(o)}的 ${i.m.length} 格${i.yr.length ? `和 ${i.yr.map(k => Rota.YT[k]).join('、')} 年校整理` : ''}換成${w}，之後每年照接`; };
    f.onchange = e => { if (e.target.id === 'hf' || e.target.id === 'ho') lists(); say(); }; f.oninput = e => { if (e.target.id === 'hx') say(); };
    f.addEventListener('click', e => { const x = e.target.closest('[data-unman]'); if (!x) return; dlg.close(); conf(Rota.unchange(C, x.dataset.unman)); rmsg = null; drawRota(); });
    lists(); say();
  }
  function pickWho(t, p, cur, l, back, go) {   // 一個人一個按鈕，點了就換
    const f = ask(`<h2>${t}</h2><p>${p}</p><div class="whos">${l.map(n => `<button type="button" class="btn${n === cur ? ' main' : ''}" value="${esc(n)}">${esc(Rota.short(n))}</button>`).join('')}</div><div class="row">${back ? '<button class="btn" type="button" data-back>換回來</button>' : ''}<button class="btn" type="button" data-no>取消</button></div>`, () => {});
    f.querySelector('.whos').onclick = e => { const x = e.target.closest('button'); if (!x) return; dlg.close(); if (x.value !== cur) go(x.value); };
    if (back) f.querySelector('[data-back]').onclick = () => { dlg.close(); back(); };
  }
  function rotaTap(k) {
    const C = Store.d.conf, c = Rota.cell(k), a = Rota.at(C, c.ym, c.role);
    if (rsw === null) return pickWho(c.t, `${a.n === a.was ? '這個月換成誰做？' : `原本是 ${esc(Rota.short(a.was))}。`}之後的輪值不變。`, a.n, folks(c.ym, a.n, a.was), a.n === a.was ? null : () => { conf(Rota.undo(C, k)); rmsg = null; drawRota(); }, n => { conf([Rota.put1(C, k, n)]); rmsg = null; drawRota(); });
    if (!rsw || rsw === k) { rsw = rsw === k ? '' : k; return drawRota(); }
    const o = Rota.cell(rsw), z = Rota.at(C, o.ym, o.role); if (z.n === a.n) { alertBox('這兩格是同一個人', '請點另一個人的名字。'); return; }
    conf(Rota.swap(C, rsw, k)); rmsg = [rsw, k]; rsw = null; drawRota();
  }
  const rotaDoc = x => { const { auto, ...b } = Rota.year(Store.d.conf, ry); Store.put('conf', b.id || 'rota-' + ry, { ...b, id: 'rota-' + ry, ...x }); drawRota(); };
  function planAsk(m) {                        // 改年保的預計月份；改回預設就不用另外記
    const y = plans().find(x => x.m === m), t = y.due || today().slice(0, 7), yy = +t.slice(0, 4), n0 = +today().slice(0, 4), a = [...new Set([yy, n0, n0 + 1, n0 + 2])].sort();
    ask(`<h2>${YR[m]}預計哪個月做</h2><p>${y.last ? `上次是 ${ymd(y.last.date)}。` : ''}前兩個月開始，首頁最上面會提醒。</p><div class="flds"><label class="fd">年<select id="ply">${a.map(v => `<option${v === yy ? ' selected' : ''}>${v}</option>`).join('')}</select></label><label class="fd">月<select id="plm">${Array.from({ length: 12 }, (_, i) => `<option value="${String(i + 1).padStart(2, '0')}"${i + 1 === +t.slice(5) ? ' selected' : ''}>${i + 1} 月</option>`).join('')}</select></label></div><p class="bad" id="ple"></p>${acts('儲存')}`, () => {
      const v = `${$('#ply').value}-${$('#plm').value}`, lm = y.last ? y.last.date.slice(0, 7) : '', p = { ...(Store.d.conf.plan || {}) };
      if (lm && v <= lm) { $('#ple').textContent = '要比上次晚。'; return false; }
      if (lm && v === addM(lm, 12)) delete p[m]; else p[m] = v; Store.put('conf', 'plan', p); drawHome();
    });
  }
  function drawHome() {
    const now = today(), R = every(), P = pdLoose(), Y = plans(), hot = Y.filter(y => y.hot);
    const ym = now.slice(0, 7), card = m => {
      const o = R.filter(r => r.m === m && r.date.slice(0, 7) === ym)[0], s = o && state(o), w = Rota.at(Store.d.conf, ym, ROLEOF[m]), l = isMo(m) && R.filter(r => r.m === m && !fin(r) && r.date && r.date.slice(0, 7) < ym).pop();
      return `<div class="card"><p><b>${nameOf(m)}</b>${w ? who(w.n) : ''}</p><span class="${s ? s.cls : ''}">${s ? s.t : '這個月還沒做'}</span>${l ? `<button type="button" class="lk" data-go="${m}" data-id="${esc(l.id)}">${l.date.slice(0, 4) === ym.slice(0, 4) || moN(ym) - moN(l.date.slice(0, 7)) < 12 ? '' : l.date.slice(0, 4) + ' 年 '}${+l.date.slice(5, 7)} 月還沒完成，繼續填</button>` : ''}<button type="button" class="btn${o && fin(o) ? '' : ' main'}" data-go="${m}" data-id="${o ? esc(o.id) : ''}">${o ? (fin(o) ? '打開' : '繼續填') : '開始'}</button></div>`; };
    const YL = y => { const b = Rota.year(Store.d.conf, +(y.due || now).slice(0, 4)), n = yrWho(b, YRK[y.m]), a = y.open ? '繼續填' : y.hot ? '開始填' : '', id = y.open ? y.open.id : !y.hot && y.last && !y.last.ext ? y.last.id : 'new';
      return `<li><button type="button" class="nm" data-go="${y.m}" data-id="${esc(id)}">${YR[y.m]}</button><span>${n ? `整理 ${who(n)}` : ''}</span><span>預計 <button type="button" class="pm" data-planm="${y.m}" aria-label="改 ${YR[y.m]} 的預計月份">${y.due ? y.due.replace('-', '.') : '還沒設定'}</button></span>${a ? `<button class="btn sm" type="button" data-go="${y.m}" data-id="${esc(id)}">${a}</button>` : Y.some(z => z.open || z.hot) ? '<i></i>' : ''}</li>`; };
    const L = R.filter(r => !flt || (CT[r.m] ? CT[r.m].grp : r.m.slice(0, 2)) === flt), li = r => { const s = state(r); return `<li><button type="button" data-go="${r.m}" data-id="${esc(r.id)}"><b>${esc(ymd(r.date) || '沒有日期')}</b><span>${nameOf(r.m, r)}</span><span class="${s.cls}">${s.t}</span></button>${r.pdf ? `<button type="button" class="btn sm" data-getpdf="${esc(r.id)}"${stale(r) ? ' title="這份 PDF 之後，報告有再改過"' : ''}>PDF${stale(r) ? '（舊）' : ''}</button>` : '<i></i>'}${r.ext ? `<button type="button" class="del" data-delext="${esc(r.id)}">刪除</button>` : ''}</li>`; };
    $('#v-home').innerHTML = `<div class="row mon"><h2>${now.slice(0, 4)} 年 ${+now.slice(5, 7)} 月</h2><button class="btn sm" id="help" type="button">使用說明</button></div>${hot.length ? `<p class="warn due">${hot.map(y => `<b>${YR[y.m]}</b> 預計 ${ymT(y.due)}，${y.t}`).join('　')}</p>` : ''}
      ${R.filter(lack2D).map(y => `<p class="warn due nx"><span><b>${YR[y.m]}</b> ${esc(ymd(y.date))} 做完了，還差 2D array</span><button class="btn sm" type="button" data-next="${esc(y.id)}">填當天的月報</button></p>`).join('')}${rotaCard(ym)}<div class="cards">${['L1', 'L2', 'CTM', 'BM'].map(card).join('')}</div>
      <section class="pan"><h2><b>年度品保</b><button class="btn sm" id="ics" type="button">加到行事曆</button></h2><ul class="yrs${Y.some(y => y.open || y.hot) ? ' act' : ''}">${Y.map(YL).join('')}</ul></section>
      <div class="links"><button type="button" data-go="PD"><b>Point dose</b><span>${P ? '有一筆還沒存檔' : '存每次的結果，用病歷號查'}</span></button><button type="button" data-go="DOSE"><b>劑量依據</b><span>L1 TG-51、L2 TG-21 的係數怎麼來</span></button>${['L1R', 'L2R'].map(m => { const o = R.find(r => r.m === m && r.draft); return `<button type="button" data-go="${m}" data-id="${o ? esc(o.id) : 'new'}"><b>${NAME[m]}</b><span>${o ? `${ymd(o.date)} 有一份暫存，繼續填` : '機器修好後的檢測，可以重做基準'}</span></button>`; }).join('')}</div>
      <section class="pan"><h2><b>所有報告</b><button class="btn sm" id="put" type="button">放入做好的 PDF</button><button class="btn sm" id="xls" type="button"${R.length ? '' : ' disabled'}>匯出 Excel</button></h2><input id="putf" type="file" accept="application/pdf,.pdf" multiple hidden>
      <div class="chips" role="group" aria-label="篩選">${[['', '全部'], ['L1', 'L1'], ['L2', 'L2'], ['CT', 'CT'], ['Brachy', 'Brachy']].map(([k, t]) => `<button type="button" data-flt="${k}" aria-pressed="${k === flt}">${t}</button>`).join('')}</div>
      ${L.length ? [...new Set(L.map(r => (r.date || '').slice(0, 4)))].map((y, i) => `<details class="yr"${i ? '' : ' open'}><summary><b>${y ? y + ' 年' : '沒有日期'}</b><small>${L.filter(r => (r.date || '').slice(0, 4) === y).length} 份</small></summary><ul class="reps">${L.filter(r => (r.date || '').slice(0, 4) === y).map(li).join('')}</ul></details>`).join('') : '<p>還沒有報告。</p>'}</section>`;
  }
  function pullPdf(id, x) { const s = Store.d.reports[id], t = x.textContent; x.disabled = true; x.textContent = '下載中…'; Cloud.files.getPdf(id).then(b => give(s.pdf.name, b, 'application/pdf')).then(() => { x.textContent = t; x.disabled = false; }, e => { if (e && e.code === 'declined') { x.textContent = t; x.disabled = false; return; } x.textContent = '再按一次'; x.disabled = false; }); }
  function goTo(m, id, neu, x) {
    const r = Store.d.reports[id], o = r || neu ? null : twin(m, today()); if (o) return askTwin(o, () => goTo(m, o.id), () => goTo(m, 'new', 1));
    if (r && r.ext === undefined) told = ''; if (r && r.ext) { const b = x && x.matches('.card .btn') ? x : $(`[data-getpdf="${id}"]`); if (r.pdf && b) pullPdf(id, b); else alertBox('PDF 還沒上傳完', '請確認網路，等左下角顯示「已存到雲端」再試。'); return; }
    if (CT[m]) { if (rep) saveNow(); location.href = `ct.html#${m}${id ? '/' + id : ''}`; return; }
    if (m !== 'PD' && m !== 'DOSE') want = { id: id && id !== 'new' ? id : undefined }; const h = { PD: 'pointdose', DOSE: 'dose' }[m] || m.toLowerCase();
    if (location.hash === '#' + h) show(h); else location.hash = h;
  }
  // 行事曆檔：每個年保放在預計月份的 1 號，前兩週提醒
  function ics() {
    const N = '\r\n', st = new Date().toISOString().replace(/[-:]|\.\d+/g, ''), e = plans().filter(y => y.due).map(y => { const d = y.due.replace('-', ''); return ['BEGIN:VEVENT', `UID:${y.m}-${d}@linac-qa`, `DTSTAMP:${st}`, `DTSTART;VALUE=DATE:${d}01`, `DTEND;VALUE=DATE:${d}02`, `SUMMARY:${YR[y.m]}（這個月要做）`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${YR[y.m]}`, 'TRIGGER:-P14D', 'END:VALARM', 'END:VEVENT'].join(N); });
    if (!e.length) return alertBox('還沒有預計月份', '先填年保的預計月份，再加到行事曆。');
    give('年度品保.ics', new TextEncoder().encode(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//linac-qa//TW', ...e, 'END:VCALENDAR', ''].join(N)), 'text/calendar');
  }

  /* ---------- 放入做好的 PDF：同一個網頁印的 CT、Brachy 會讀出數字，其他的只存檔 ---------- */
  function guess(name, t) {                    // 從內容或檔名認種類與日期
    const x = t.replace(/\s/g, ''), hd = x.slice(0, 700), yr = /年度|年品質|annual/i.test(name + hd);
    const m = CTR.kind(x) || (/CT.?SIM/i.test(name) ? (yr ? 'CTY' : 'CTM') : /近接|brachy/i.test(name) ? (yr ? 'BY' : 'BM') : /L1|edge/i.test(name) ? (yr ? 'L1Y' : 'L1') : /L2/i.test(name) ? (yr ? 'L2Y' : 'L2') : /L1|edge/i.test(hd) ? (yr ? 'L1Y' : 'L1') : /L2|synergy/i.test(hd) ? (yr ? 'L2Y' : 'L2') : '');
    let d = x.match(/日期[:：](20\d{2})[.\/年](\d{1,2})[.\/月](\d{1,2})/); const w = x.match(/日期[:：](1\d{2})年(\d{1,2})月(\d{1,2})日/), a = name.match(/(20\d{2})[.\-_]?(\d{2})[.\-_]?(\d{2})/), b = name.match(/(?:^|\D)(\d{2})(\d{2})(\d{2})(?:\D|$)/);
    if (!d) d = w ? [0, +w[1] + 1911, w[2], w[3]] : a || (b && [0, '20' + b[1], b[2], b[3]]);
    const s = d ? `${d[1]}-${String(d[2]).padStart(2, '0')}-${String(d[3]).padStart(2, '0')}` : ''; return { m, date: isNaN(Date.parse(s)) ? '' : s };
  }
  async function putPdf(list) {
    const l = []; ask('<h2>讀取中…</h2><div class="row"><button class="btn" type="button" data-no>取消</button></div>', () => {});
    for (const f of list) {
      if (!/\.pdf$/i.test(f.name)) { l.push({ name: f.name, err: '不是 PDF' }); continue; }
      try {
        const bytes = new Uint8Array(await f.arrayBuffer()), t = await CTR.lines(await getPdfjs(), bytes), r = CTR.best(t.sets), g = guess(f.name, t.pages.join('\n'));
        if (r) { const p = every().find(x => x.m === r.m && !x.ext), same = p && p.S.bA0 === r.S.bA0; r.S = { ...(p ? p.S : {}), ...r.S }; if (r.m === 'BM' && !same) r.S.bsrc_dt = ''; }   // 換射源時間沒有印出來，活度一樣才沿用
        l.push({ name: f.name, bytes, r, m: r ? r.m : g.m, date: r && r.date ? r.date.replace(/\./g, '-') : g.date, c: r && CTR.check(r) });
      } catch (e) { console.error(e); l.push({ name: f.name, err: '打不開，檔案可能壞了或有密碼' }); }
    }
    if (!dlg.open) return; dlg.close(); const good = l.filter(x => !x.err), all = { L1: NAME.L1, L2: NAME.L2, CTM: CT.CTM.name, BM: CT.BM.name, ...YR };
    if (!good.length) return alertBox('沒有可以放入的檔案', l.map(x => `${x.name}：${x.err}`).join('；'));
    const okc = x => !x.c.miss.length && !x.c.off.length, note = x => (!x.r ? '只存檔，數字不會進歷次。' : okc(x) ? `讀到 ${x.c.all} 格，重算的結果跟印的一樣。` : `讀到 ${x.c.all - x.c.miss.length} 格${x.c.miss.length ? `，${x.c.miss.length} 格沒讀到` : ''}${x.c.off.length ? '，有數字跟印的結果對不上' : ''}。存進去後請打開看一下。`);
    const same = (m, d) => every().find(r => r.m === m && r.date === d);
    const f = ask(`<h2>放入做好的 PDF</h2>${l.map((x, i) => `<div class="putr"><b>${esc(x.name)}</b>${x.err ? `<p class="warn">${esc(x.err)}</p>` : `<div class="row"><select data-pm="${i}" aria-label="種類"${x.r ? ' disabled' : ''}><option value="">選種類</option>${Object.entries(all).map(([k, t]) => `<option value="${k}"${k === x.m ? ' selected' : ''}>${t}</option>`).join('')}</select><input type="date" data-pd="${i}" value="${x.date}" aria-label="日期"></div><p class="tip${x.r && !okc(x) ? ' hotx' : ''}">${note(x)}</p><p class="tip" data-ps="${i}"></p>`}</div>`).join('')}${acts('存進去')}`, () => {
      good.forEach(x => { const i = l.indexOf(x); x.m = f.querySelector(`[data-pm="${i}"]`).value; x.date = f.querySelector(`[data-pd="${i}"]`).value; });
      const lack = good.filter(x => !x.m || !x.date); if (lack.length) { lack.forEach(x => { f.querySelector(`[data-ps="${l.indexOf(x)}"]`).textContent = '請選種類和日期。'; }); return false; }
      good.forEach(savePut);
    });
    const tell = () => good.forEach(x => { const i = l.indexOf(x); f.querySelector(`[data-ps="${i}"]`).textContent = same(f.querySelector(`[data-pm="${i}"]`).value, f.querySelector(`[data-pd="${i}"]`).value) ? '這一天已經有一份，只會把 PDF 附上去，不會改原本的數字。' : ''; }); f.addEventListener('input', tell); tell();
  }
  function savePut(x) {
    let o = every().find(r => r.m === x.m && r.date === x.date);
    if (!o) {
      o = { id: `${x.m}-${x.date.replace(/-/g, '')}-${Date.now().toString(36).slice(-4)}`, m: x.m, date: x.date, at: Date.now() };
      if (x.r) { const D = CT[x.m]; x.r.d[D.date] = x.date.replace(/-/g, '.'); Object.assign(o, { d: x.r.d, S: x.r.S, ov: x.r.ov, st: {}, left: x.c.miss.length, insp: x.r.d[D.by] || '', rev: x.r.d[D.rev] || '', from: 'pdf' }); } else o.ext = 1;
      Store.put('reports', o.id, o);
    }
    keepPdf(o.id, { bytes: x.bytes, name: x.name }); drawHome();
  }

  /* ================= 劑量依據：TG-51、TG-21 ================= */
  const dz = { L1: '', L2: '' };
  function drawDose() {
    const A = Object.entries(Store.d.conf).filter(([k]) => k.startsWith('dose-')).map(([k, v]) => ({ ...v, k })).sort((a, b) => (a.date < b.date ? 1 : -1)), now = today();
    const cur = (m, k) => { const h = Calc.base(Store.d.base[m], k, now); return h ? num(h.v) : NaN; };
    const SUB = /^(ND,W|kQ|kecal|R50|I50|Rp|E0|Ez|dref|dmax|Dmax|D5cm|Pion|Ppol|PQgr|Pwall|Prepl|NK|NX|Ngas|Aion|Awall|βwall|CE|Cλ|Fx|Fe)$/, sub = t => (t === "k'R50" ? 'k′<sub>R50</sub>' : SUB.test(t) ? `${t[0]}<sub>${esc(t.slice(1))}</sub>` : esc(t));
    const row = (d, b, r) => {                 // 有 b 的列，跟月報現在用的基準值比
      const live = r.b ? b.cols.map(c => cur(d.m, r.b + c)) : [], has = live.some(ok), p = r.d ?? Math.max(...r.v.map(v => (String(v).split('.')[1] || '').length)), dif = i => ok(live[i]) && Math.abs(live[i] - num(r.v[i])) > 1.05 * 10 ** -p, bad = live.some((_, i) => dif(i));
      return `<tr${r.s ? ' class="big1"' : ''}><th scope="row">${sub(r.t)}${has ? `<small class="${bad ? 'bad' : 'good'}">${bad ? '月報用的不同' : '月報用'}</small>` : ''}</th>${r.v.map((v, i) => `<td>${esc(v)}${dif(i) ? `<small class="bad">月報 ${fix(live[i], p)}</small>` : ''}</td>`).join('')}<td class="hw">${esc(r.how)}</td></tr>`;
    };
    const block = (d, b) => `<section class="pan"><h2><b>${esc(b.t)}</b><small>${esc(b.sub)}</small></h2><table class="dz${b.cols.length > 3 ? ' many' : ''}"><colgroup><col style="width:112px">${b.cols.map(() => '<col>').join('')}<col class="hw"></colgroup><thead><tr><th></th>${b.cols.map(c => `<th scope="col">${esc(c)}</th>`).join('')}<th class="hw">怎麼來</th></tr></thead><tbody>${b.rows.map(r => row(d, b, r)).join('')}</tbody></table></section>`;
    const one = m => {
      const l = A.filter(d => d.m === m); if (!l.length) return ''; const d = l.find(x => x.k === dz[m]) || l[0], c = [[], []], n = [0, 0]; d.blocks.forEach(b => { const i = n[0] <= n[1] ? 0 : 1; c[i].push(block(d, b)); n[i] += b.rows.length + 3; });
      return `<div class="dh"><h3>${m}　${esc(d.proto)}</h3>${l.length > 1 ? `<select data-dz="${m}" aria-label="${m} 選日期">${l.map(x => `<option value="${esc(x.k)}"${x.k === d.k ? ' selected' : ''}>${ymd(x.date)}</option>`).join('')}</select>` : ''}</div><section class="pan"><dl class="di">${d.info.map(([k, v]) => `<div><dt>${sub(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${d.note ? `<p class="tip">${esc(d.note)}</p>` : ''}</section><div class="cols c2"><div>${c[0].join('')}</div><div>${c[1].join('')}</div></div>`;
    };
    $('#v-dose').innerHTML = `<h2 class="mon">劑量依據</h2>${A.length ? one('L1') + one('L2') : '<p>還沒有資料。</p>'}`;
  }

  /* ---------- 匯出 Excel：每台一張結果、一張讀數，一次量測一欄 ---------- */
  function exportXls() {
    const keep = rk, S = [], v0 = x => (x === undefined || x === null || String(x).trim() === '' ? '' : /^[-+]?\d*\.?\d+$/.test(String(x).trim()) ? Number(x) : String(x));
    try {
      ['L1', 'L2', 'L1Y', 'L2Y', 'L1R', 'L2R'].forEach(k => {
        const R = every().filter(r => r.m === k && !r.ext).reverse().map(full); if (!R.length) return; kindTo(k);
        const V = R.map(calc), head = n => ['h', n, ...R.map(r => ymd(r.date))], pad = R.map(() => ''), who = [['s', '基本資料', ...pad], ['d', '檢查人員', ...R.map(r => r.insp || '')], ['d', '覆核人員', ...R.map(r => r.rev || '')], ['d', '總評', ...V.map(v => ({ pass: '合格', fail: '不合格' }[v.total] || `還有 ${v.left} 格`))]];
        const res = [head('結果'), ...who]; histRows().forEach(([t, rows]) => { res.push(['s', t, ...pad]); rows.forEach(([n, f, d]) => res.push(['d', n, ...R.map((r, i) => { const x = f(r, V[i]); return typeof x === 'number' ? (ok(x) ? Number(d === undefined ? x : x.toFixed(d)) : '') : v0(x); })])); });
        S.push({ name: `${NAME[k]} 結果`, w: [30, 14], fix: 1, rows: res });
        const box = document.createElement('div'); box.innerHTML = (fx ? fixHtml() : '') + { L1: l1Html, L2: l2Html, L1Y: l1yHtml, L2Y: l2yHtml }[mk]().join('');
        const raw = [head('讀數')], done = new Set(['insp', 'rev', 'date']), G = [];
        $$('[data-f]', box).forEach(x => { const f = x.dataset.f; if (done.has(f)) return; done.add(f);
          const h = x.closest('section'), sg = x.closest('tbody') && x.closest('tbody').querySelector('.seg b'), ttl = [h && h.querySelector('h2>b') ? h.querySelector('h2>b').textContent : '', sg ? sg.textContent : ''].filter(Boolean).join('　') || (/^(meter|chamber|T|P|Pu)$/.test(f) ? '儀器與溫壓' : /^fs\./.test(f) ? '平坦性與對稱性' : '其他'), ln = x.closest('.line'), lb = x.closest('label.fd');
          const n = ({ mlc: '多葉準直儀 ', jaw: '遮檔器 ' }[f.split('.')[0]] || '') + (x.type === 'radio' ? (ln ? ln.firstElementChild.textContent : f) : x.getAttribute('aria-label') || (lb ? lb.firstChild.textContent : f));
          let g = G.find(z => z.t === ttl); if (!g) G.push(g = { t: ttl, l: [] }); const key = n.trim().replace(/\s*R?\d$/, ''), row = (['d', n.trim(), ...R.map(r => { const y = v0(get(r, f)); return y === 'Y' ? '是' : y === 'N' ? '否' : y; })]);
          let q = g.l.length; for (let z = g.l.length - 1; z >= 0; z--) if (/R\d$/.test(n) && g.l[z][0] === key) { q = z + 1; break; } g.l.splice(q, 0, [key, row]); });
        G.forEach(g => raw.push(['s', g.t, ...pad], ...g.l.map(z => z[1])));
        raw.push(['s', '總評', ...pad], ['d', '總評文字', ...V.map(v => String(v.note || '').replace(/\s*\n\s*/g, ' '))]);
        S.push({ name: `${NAME[k]} 讀數`, w: [40, 14], fix: 1, rows: raw });
      });
      Object.keys(CT).forEach(k => {
        const R = every().filter(r => r.m === k && !r.ext).reverse(); if (!R.length) return; const O = R.map(r => CTD.calc(r)), pad = R.map(() => '');
        const rows = [['h', '結果', ...R.map(r => ymd(r.date))], ['s', '基本資料', ...pad], ['d', '檢查人員', ...R.map(r => r.insp || '')], ['d', '覆核人員', ...R.map(r => r.rev || '')], ['d', '總評', ...R.map(r => (r.left ? `還有 ${r.left} 格` : r.ov))]];
        CTD.HIST[k].forEach(([t, l]) => { rows.push(['s', t, ...pad]); l.forEach(([n, f, d]) => rows.push(['d', n, ...R.map((r, i) => { const x = f(r, O[i]); return typeof x === 'number' ? (ok(x) ? Number(x.toFixed(d)) : '') : v0(x); })])); }); S.push({ name: CT[k].name, w: [30, 18], fix: 1, rows });
      });
      kindTo(keep); const QT = { ndw: 'ND,W', nk: 'NK', pelec: 'Pelec' };
      S.push({ name: '校正紀錄', w: [10, 18, 14, 10, 14, 12, 14, 26], rows: [['h', '種類', '型號', '序號', '係數', '校正日期', '數值', 'Aion', '報告編號'], ...cals().sort((a, b) => (a.kind + a.sn + a.q + a.date < b.kind + b.sn + b.q + b.date ? -1 : 1)).map(c => ['t', c.kind === 'meter' ? '靜電計' : '游離腔', c.model, String(c.sn), QT[c.q] || c.q, ymd(c.date), v0(c.v), v0(c.aion), c.report || ''])] });
      const B = []; ['L1', 'L2', 'L1Y', 'L2Y'].forEach(k => Object.keys(BASES[k]).forEach(b => ((Store.d.base[k] || {})[b] || []).forEach(x => { if (x.at) B.push(['t', NAME[k].slice(0, 2) + (isY(k) ? ' 年度' : ''), BASES[k][b][0].replace(/<[^>]+>/g, ''), ymd(x.from), v0(x.old), v0(x.v), [x.src && `${ymd(x.day)} ${x.src}`, x.why].filter(Boolean).join('，')]); })));
      if (B.length) S.push({ name: '基準值異動', w: [12, 34, 14, 12, 12, 40], rows: [['h', '機器', '項目', '開始使用', '原本', '改成', '原因'], ...B] });
    } finally { kindTo(keep); }
    return Excel.build(S);
  }

  /* ---------- 帳號與使用者 ---------- */
  async function drawAcct() {
    const C = window.Cloud, box = document.createElement('section'); if (!C || !C.me) return; box.className = 'pan'; box.id = 'acct'; $('#v-calibration').append(box);
    const row = m => `<div class="line"><span><b>${esc(m.name || m.email)}</b><small class="mailto">${esc(m.email)}</small>${m.ok ? '' : '<small class="away">等你同意</small>'}</span><span class="row">${m.ok ? '' : `<button class="btn main sm" type="button" data-allow="${esc(m.email)}">同意</button>`}${m.email === C.me.email ? '<small>你自己</small>' : `<button class="btn sm" type="button" data-kick="${esc(m.email)}">${m.ok ? '移除' : '不同意'}</button>`}</span></div>`;
    const put = l => { box.innerHTML = `<h2><b>${C.me.admin ? '使用者' : '帳號'}</b>${C.me.admin ? '<small>新的人先用 Google 登入一次，名字就會出現在這裡</small>' : ''}<button class="btn sm" id="signout" type="button">登出</button></h2>${l.map(row).join('')}`; };
    put([C.me]); if (C.me.admin) try { put(await C.members()); } catch (e) { box.insertAdjacentHTML('beforeend', '<p class="warn">使用者名單讀不到，請確認網路。</p>'); }
  }

  /* ================= 換頁與事件 ================= */
  const mon = () => ['l1', 'l2', 'l1y', 'l2y', 'l1r', 'l2r'].includes(tab);
  function show(t) {
    tab = ['l1', 'l2', 'l1y', 'l2y', 'l1r', 'l2r', 'pointdose', 'dose', 'calibration', 'rota'].includes(t) ? t : 'home'; document.body.dataset.tab = mon() ? 'fill' : tab; scrollTo(0, 0);
    $('#v-month').hidden = !mon(); ['home', 'pointdose', 'dose', 'calibration', 'rota'].forEach(k => { $('#v-' + k).hidden = k !== tab; });
    $('#meta').classList.remove('open'); $('#who').setAttribute('aria-expanded', false); if (rep) saveNow(); const w = want; want = null;
    if (mon() && (w || rk !== tab.toUpperCase() || !rep)) {
      kindTo(tab.toUpperCase()); Store.ls.set('mk', rk);
      $('#v-month').dataset.m = mk; $('#v-month').dataset.fix = fx ? 1 : ''; $('#inspbox').innerHTML = isY(mk) ? '<input data-f="insp" id="m-insp" list="p-insp" autocomplete="off" aria-label="檢查人員">' : '<select data-f="insp" id="m-insp" aria-label="檢查人員"></select>'; more = false; $('#v-month').dataset.form = rk; panel(false); $('#file').accept = mk !== 'L2' ? '.pdf,.mcc' : 'application/pdf,.pdf';
      if (w) { openRep(w.id); if (w.set) { Object.assign(rep, w.set); load($('#v-month'), rep); paintMo(); listReps(); pullMonth(); } } else if (last[rk] && Store.d.reports[last[rk]]) openRep(last[rk]); else first();
    }
    $$('.bar nav a').forEach(a => { if (a.hash === '#' + (tab === 'home' ? '' : tab) || ((tab === 'home' || tab === 'rota') && a.hash === '#home')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    refresh();
  }
  function refresh() {
    $('#p-insp').innerHTML = ppl('insps').map(p => `<option value="${esc(p)}">`).join('');
    if (mon() && rep && !changed && !Store.d.reports[rep.id] && ['meter', 'chamber'].some(k => rep[k] && gone(rep[k], k, mk))) rep = fresh();
    if (mon() && rep) { load($('#v-month'), rep); paintMo(); showFiles(); }
    if (tab === 'pointdose') { if (!pd) newPd(); drawPd(); }
    if (tab === 'calibration') { drawCal(); drawAcct(); }
    if (tab === 'home') drawHome();
    if (tab === 'rota') drawRota(); else { rsw = rmsg = null; }
    if (tab === 'dose') drawDose();
  }

  document.addEventListener('input', e => {
    const x = e.target, f = x.dataset.f, h = x.closest('[data-form]');
    if (x.id === 'note') { rep.note = x.value; touch(); return; }
    if (x.id === 'pdq') { pdq = x.value; paintList(); return; }
    if (x.dataset.org) { const o = { ...org() }, k = x.dataset.org; o[k] = /^(insps|revs)$/.test(k) ? x.value.split(/[、,，\s]+/).filter(Boolean) : x.value.trim(); clearTimeout(orgTimer); orgTimer = setTimeout(() => Store.put('conf', 'org', o), 700); Store.d.conf.org = o; return; }
    if (!f || !h) return;
    if (h.dataset.form !== 'pd') {
      if (f.startsWith('tune.')) Tune.open(rep, M.E); set(rep, f, x.value); if (f === 'tune.on' && x.value === 'Y') tuneWho(); third(rep, f, h); const m = mk === 'L2' && f.match(/^lf\.(\w+)\.[LR](\w\d)$/); if (m) rep.lf[m[1]]['D' + m[2]] = '';     // 手動改過，就不用報告的 R−L
      if (f === 'date') $$('[data-f=date]', h).forEach(y => { if (y !== x) y.value = x.value; }); if (f === 'date' && !fx && !changed && !Store.d.reports[rep.id]) paintMo(); else touch(); if (f === 'date' || (f === 'kind' && fx)) { showFiles(); pullMonth(); }
    } else {
      if (x.type !== 'radio' || x.checked) { set(pd, f, x.value); third(pd, f, h); }
      if (f === 'm') { if (!PD.MACH[pd.m].e.includes(pd.e)) pd.e = '6X'; }
      if (f === 'm' || f === 'e') { drawPd(); $(`#pd-${f}-${x.value}`).focus(); } else { if (f === 'site') load(h, pd); paintPd(); }
    }
  });
  document.addEventListener('change', e => {
    const x = e.target;
    if (x.id === 'rlist') { saveNow(); openRep(x.value); }
    if (x.id === 'ryear') { const n = Object.values(Store.d.reports).filter(z => z.m === rk && !z.ext && (z.date || '').startsWith(x.value)).sort((a, b) => (a.date < b.date ? 1 : -1))[0]; if (n) { saveNow(); openRep(n.id); } }
    if (x.dataset.f === 'date' && x.closest('#v-month') && rep) askDate(x.value);
    if (x.dataset.tn) tuneTick(x.dataset.tn, x.checked);
    if (x.dataset.tw) { const t = Tune.open(rep, M.E); t.by = t.by.filter(n => n !== x.dataset.tw); if (x.checked) t.by.push(x.dataset.tw); touch(); }
    if (x.id === 'putf') { putPdf([...x.files]); x.value = ''; }
    if (x.dataset.rbk) { const k = 'rbk-' + x.dataset.rbk; conf([[k, x.checked ? { id: k, at: Date.now() } : null]]); refresh(); }
    if ('ry' in x.dataset) { ry = +x.value; rmsg = null; drawRota(); }
    if (x.dataset.dz) { dz[x.dataset.dz] = x.value; drawDose(); }
    if (x.id === 'file') { take([...x.files], grpNow); x.value = ''; }
    if (x.dataset.sel) { rep.sel[x.dataset.sel] = x.checked ? 1 : 0; touch(); }
    if ('nb' in x.dataset) { rep.nb = rep.nb || {}; if (x.type === 'checkbox' ? x.checked : x.value) rep.nb[x.dataset.nb] = 1; else delete rep.nb[x.dataset.nb]; nbFocus = `[data-nb="${x.dataset.nb}"][value="${x.value}"]`; touch(); }
    if (x.dataset.mb) { rep.nb = { ...rep.nb, [x.dataset.mb]: x.checked ? 1 : 0 }; touch(); }
    if ('nbfrom' in x.dataset) { rep.from = x.value; touch(); }
    if (x.id === 'pd-sw') { pd.sw = x.checked ? 'Y' : 'N'; paintPd(); }
    if (x.dataset.pick) { A.pick[x.dataset.pick] = x.value; apply(true, false); Store.files.set(rep.id, A); load($('#v-month'), rep); touch(); showFiles(); }
  });
  document.addEventListener('click', e => {
    if (e.target.closest('#total.go')) return hop(M.SEC.map(([s]) => s));
    const x = e.target.closest('button'); if (!x) return; const q = x.dataset;
    if (q.st) { const [s, l] = q.st.split('|'); return hop([s], l && l.split(',')); }
    if (q.tab && !x.className && e.target.closest('#steps span')) { if (+q.tab !== pg) spot = null; turn(+q.tab); return hop(M.TABS[+q.tab][1].filter(s => vm.st[s] !== 'skip')); }
    if (q.b) editBase(q.doc, q.b);
    else if (q.pdf) wantPdf(q.pdf);
    else if (q.tab) turn(+q.tab, true);
    else if (q.sec) { dlg.close(); turn(pageOf(q.sec)); $('#s-' + q.sec).scrollIntoView({ block: 'start' }); }
    else if (q.rm) { A.files.splice(+q.rm, 1); Store.files.set(rep.id, A); showFiles(); }
    else if (q.delbeam) { const d = +q.delbeam, s = {}; Object.keys(pd.same || {}).forEach(k => { const p = k.split('.'), n = +p[1]; if (n !== d) { if (n > d) p[1] = n - 1; s[p.join('.')] = 1; } }); pd.same = s; pd.beams.splice(d, 1); drawPd(); }
    else if (q.delcal) ask(`<h2>刪除這筆校正？</h2><p>用到這筆係數的報告，重新產生時會改用別筆。</p>${acts('刪除')}`, () => { Store.del('cal', q.delcal); refresh(); });
    else if (x.id === 'choose' || 'choose' in q) { grpNow = q.choose || ''; $('#file').click(); }
    else if (q.save) { if (q.save === 'fin') finish(); else saveDraft(); }
    else if (q.tk) tankPick(q);
    else if (q.tna) { const l = jumps(rep, vm); Tune.open(rep, M.E).on = q.tna; if (q.tna === 'Y') { tuneWho(); l.forEach(x => tuneTick('out.' + x.e, true, 1)); } load($('#v-month'), rep); touch(); }
    else if (x.id === 'tnadd') { rep.note = Tune.join(Tune.text(rep, vm.o), rep.note); touch(); }
    else if (q.nball) { const l = vm.cmp[q.nball], on = l.every(r => rep.nb[r.key]); l.forEach(r => { if (on) delete rep.nb[r.key]; else rep.nb[r.key] = 1; }); touch(); }
    else if ('next' in q) { if (rep) saveNow(); const y = q.next ? Store.d.reports[q.next] : rep; if (y) toMonth(y); }
    else if (x.id === 'fbtn') panel($('#drop').hidden);
    else if (x.id === 'who') { const on = $('#meta').classList.toggle('open'); x.setAttribute('aria-expanded', on); }
    else if (x.id === 'rnew') { saveNow(); newRep(); }
    else if (q.carry) keepLast(+q.carry);
    else if (q.open) { saveNow(); openRep(q.open); $('#rlist').value = q.open; }
    else if (x.id === 'hmore') { more = !more; paintHist(); }
    else if (x.id === 'rdel') ask(`<h2>刪除 ${esc(ymd(rep.date))} 這份報告？</h2><p>刪除後不能復原。${Repair.mine(Store.d.base[mk], rep.id).length ? '這份設的新基準也會一起取消，恢復原本的基準。' : ''}</p>${acts('刪除')}`, () => { clearTimeout(timer); changed = false; const id = rep.id; if (Repair.mine(Store.d.base[mk], id).length) Store.put('base', mk, Repair.write(Store.d.base[mk], rep, [])); Store.files.del(id); Store.del('reports', id); first(); });
    else if (x.id === 'autonote') { rep.note = null; touch(); }
    else if (x.id === 'addbeam') { if (pd.beams.length === 1 && pd.beams[0].n === '整個計畫') pd.beams[0].n = 'Arc 1'; pd.beams.push(PD.beam('Arc ' + (pd.beams.length + 1))); drawPd(); $(`#pd-beams-${pd.beams.length - 1}-tps`).focus(); }
    else if (q.pdtab) { pdTab = q.pdtab; drawPd(); $(`[data-pdtab="${pdTab}"]`).focus(); }
    else if (x.id === 'pdsave') savePd();
    else if (x.id === 'pdnew') pdAsk(() => { newPd('new'); drawPd(); $('#pd-no').focus(); });
    else if (x.id === 'pdnext' || x.id === 'pdagain') { newPd(x.id === 'pdnext' ? 'next' : 'again'); drawPd(); $(x.id === 'pdnext' ? '#pd-beams-0-tps' : '#pd-beams-0-r-0').focus(); }
    else if (x.id === 'pdsee') { pdq = pd.no.trim(); pdTab = 'list'; drawPd(); }
    else if (q.pdo) openPd(q.pdo);
    else if (x.id === 'pddel') pdKill(pd.id);
    else if (q.pdx) pdKill(q.pdx);
    else if ('kit' in q) { x.closest('.shut').classList.remove('shut'); $(`#${mk.toLowerCase()}-T`).focus(); }
    else if (q.go) goTo(q.go, q.id, 0, x);
    else if ('flt' in q) { flt = q.flt; drawHome(); $(`[data-flt="${flt}"]`).focus(); }
    else if (q.getpdf) pullPdf(q.getpdf, x);
    else if (q.rota) { ry = +q.rota; rsw = rmsg = null; location.hash = 'rota'; }
    else if (q.rn) rotaTap(q.rn);
    else if (q.ryr) { const b = Rota.year(Store.d.conf, ry), n = yrWho(b, q.ryr), e = ry + '-12'; pickWho(`${ry} 年 ${Rota.YT[q.ryr]} 年校整理`, '選到的人本來排別項的話，兩項會對調。', n, folks(e, n), null, v => rotaDoc({ yr: Rota.yrSet(b, q.ryr, Rota.seat(Store.d.conf, v, e)) })); }
    else if (q.planm) planAsk(q.planm);
    else if (x.id === 'rswap') { rsw = rsw === null ? '' : null; rmsg = null; drawRota(); }
    else if (x.id === 'rman') { rsw = null; drawRota(); manAsk(); }
    else if (x.id === 'rback') { conf(Array.isArray(rmsg) ? Rota.swap(Store.d.conf, ...rmsg) : Rota.unchange(Store.d.conf, rmsg.id)); rmsg = null; drawRota(); }
    else if (x.id === 'rok') rotaDoc({ ok: 1 });
    else if (x.id === 'rprint') { rsw = rmsg = null; drawRota(); print(); }
    else if (x.id === 'put') $('#putf').click();
    else if (x.id === 'help') showHelp();
    else if (x.id === 'ics') ics();
    else if (q.delext) ask(`<h2>刪除這份 PDF？</h2><p>${esc(ymd(Store.d.reports[q.delext].date))} 的 ${nameOf(Store.d.reports[q.delext].m)}。刪除後不能復原。</p>${acts('刪除')}`, () => { Store.files.del(q.delext); Store.del('reports', q.delext); drawHome(); });
    else if (x.id === 'xls') { try { give(`加速器QA_${today().replace(/-/g, '')}.xlsx`, exportXls(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); } catch (e) { console.error(e); alertBox('Excel 沒有產生', '資料都還在，請再按一次。'); } }
    else if (x.id === 'signout') { const n = Store.unsent; ask(`<h2>登出？</h2><p>${n ? `還有 ${n} 筆沒傳到雲端，現在登出會不見。請先連上網路等它存好。` : '這台電腦上暫存的資料會清掉，雲端的不受影響。'}</p>${acts(n ? '還是要登出' : '登出')}`, () => { Cloud.signOut(); }); }
    else if (q.allow) { x.disabled = true; Cloud.allow(q.allow).then(refresh, () => { x.disabled = false; alertBox('沒有成功', '請確認網路後再按一次。'); }); }
    else if (q.kick) ask(`<h2>移除 ${esc(q.kick)}？</h2><p>他就看不到資料了。之後再登入，要你重新同意。</p>${acts('移除')}`, () => { Cloud.remove(q.kick).then(refresh, () => alertBox('沒有成功', '請確認網路後再按一次。')); });
    else if (q.away) { setOut(q.away, out1(q.away).length ? [] : [...new Set(cals().filter(c => c.sn === q.away).map(c => c.q))]); refresh(); }
    else if (x.id === 'addcal') addCal();
    else if (x.id === 'pvsave') saveFile();
    else if (x.id === 'pvclose') $('#pv').close();
  });
  $('#v-month').addEventListener('focusin', e => { if (e.target.dataset.f) spot = e.target; });
  document.addEventListener('touchstart', () => {}, { passive: true });      // iPhone 要有這個，按下去才會變色
  steps.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); turn(pg + d); $('#tab-' + pg).focus(); });
  // Enter 跳下一格：讀數表往下走，其他表往右走
  document.addEventListener('keydown', e => {
    const x = e.target; if (x.tagName !== 'INPUT' || !x.dataset.f || e.isComposing) return;
    const dy = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (dy && x.closest('td')) {              // 上下鍵：同一欄的上一格、下一格
      const c = x.closest('td').cellIndex, col = [...(x.closest('[data-down]') || x.closest('table')).querySelectorAll('tr')].map(r => r.cells[c] && r.cells[c].querySelector('input:not(:disabled)')).filter(i => i && i.offsetParent), t = col[col.indexOf(x) + dy];
      if (t) { e.preventDefault(); t.focus(); t.select(); } return;
    }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const rt = x.closest('[data-form]'), all = $$('input[data-f]:not([type=radio]):not(:disabled)', x.closest('.pg') || rt).filter(i => i.offsetParent && (i === x || !i.classList.contains('txt') && !i.classList.contains('same'))), t = x.closest('[data-down]'); let list = all;
    if (t) {
      const bs = $$('tbody', t), rs = $$('tr', t), seq = t.dataset.down === 'seg', pos = i => { const b = i.closest('tbody'); return [i.closest('td').cellIndex, rs.indexOf(i.closest('tr')), seq ? bs.indexOf(b) : b.id === 'x80' ? 1 : 0]; }, inT = all.filter(i => t.contains(i)).sort((a, b) => { const p = pos(a), q = pos(b); return p[2] - q[2] || p[0] - q[0] || p[1] - q[1]; });
      const at = all.indexOf(all.find(i => t.contains(i))); list = [...all.slice(0, at), ...inT, ...all.slice(at + inT.length)];
    }
    let n = list[list.indexOf(x) + 1];
    if (/^v\.\w+\.v$/.test(x.dataset.f) && !bare(x.value)) n = list.slice(list.indexOf(x) + 1).find(i => !(/^v\.\w+\.t/.test(i.dataset.f) && rep.v[i.dataset.f.split('.')[1]].t.every(bare)));      // 直接填實測的人，往右一欄還是實測
    if (!n && mon() && x.closest('.pg') && pg < M.TABS.length - 2) { turn(pg + 1, true); n = $$('.pg:not([hidden]) input[data-f]:not([type=radio]):not(:disabled)')[0]; }
    if (n) { n.focus(); if (n.select && n.type !== 'date') n.select(); }
  });
  const drop = $('#drop');
  ['dragover', 'drop'].forEach(k => window.addEventListener(k, e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); if (mon()) panel(true); drop.classList.toggle('over', k === 'dragover' && mon()); if (k === 'drop' && mon()) take([...e.dataTransfer.files]); if (k === 'drop' && tab === 'home') putPdf([...e.dataTransfer.files]); } }));
  window.addEventListener('dragleave', e => { if (!e.relatedTarget) drop.classList.remove('over'); });
  window.addEventListener('hashchange', () => show(location.hash.slice(1)));
  window.addEventListener('beforeunload', e => { if (pdLoose()) e.preventDefault(); });      // Point dose 還沒存就關掉，瀏覽器會先問
  document.addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.pp; if (k !== undefined) { if (e.target.open) pdOpen.add(k); else pdOpen.delete(k); } }, true);
  window.addEventListener('pagehide', () => { if (rep) saveNow(); });
  $('#pv').addEventListener('close', () => { seen++; });

  /* ================= 開始 ================= */
  function first() {                           // 開最近一份還沒出 PDF 的；都出過就開新的
    const r = Object.values(Store.d.reports).filter(x => x.m === rk && !x.done && !x.old && !x.ext && !(fx && x.fin)).sort((a, b) => (b.at || 0) - (a.at || 0))[0];
    const o = r || twin(rk, today()); openRep(o && o.id);      // 這個月已經做完一份，就開那一份，不要多出空白的
  }
  function boot(h) {
    h = h && h.v === 1 ? h : {};
    if (h.pd) pd = h.pd;
    const snap = () => ({ v: 1, rid: rep && rep.id, pd }); if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(snap);
    show(location.hash.slice(1));
    const back = () => rep && h.rid && Store.d.reports[h.rid] && Store.d.reports[h.rid].m === rk; let picked = !!back(); if (picked) openRep(h.rid);
    // 首頁正按著的時候資料剛好更新，先不重畫，不然按下去的那一格會被換掉，等於沒按到
    let held = 0, late = 0; const home = () => { if (held) late = 1; else drawHome(); }, off = () => { clearTimeout(held); held = setTimeout(() => { held = 0; if (late && tab === 'home') drawHome(); late = 0; }, 60); };
    $('#v-home').addEventListener('pointerdown', () => { clearTimeout(held); held = setTimeout(off, 3000); }); ['pointerup', 'pointercancel'].forEach(k => addEventListener(k, () => { if (held) off(); }));
    const again = () => { if (tab === 'home' && held) late = 1; else refresh(); };
    Store.start(c => {
      if (c === 'pdose') { pdIn(); if (tab === 'home') home(); return; }
      if (!rep) { if (tab !== 'calibration' || !(document.activeElement && document.activeElement.dataset.org)) again(); return; }
      if (c === 'reports') {
        const s = Store.d.reports[rep.id];
        if (!picked && !changed) { picked = Object.keys(Store.d.reports).length > 0; if (back()) openRep(h.rid); else first(); }
        else if (s && !changed && (s.at || 0) > (rep.at || 0)) { rep = merge(M.blank(rep.id, ''), s); if (mon()) { load($('#v-month'), rep); paintMo(); } }   // 另一台筆電改的
        listReps(); if (tab === 'home') home(); if (tab === 'rota') drawRota();
      } else if (!dlg.open || c === 'conf') { if (!(tab === 'calibration' && document.activeElement && document.activeElement.dataset.org)) again(); }
    }, m => { const bad = $('#sync2'); bad.hidden = !['slow', 'local', 'error'].includes(m); $('#sync').classList.toggle('bad', !bad.hidden); $('#sync').textContent = bad.textContent = { cloud: '已存到雲端', saving: '儲存中…', slow: '還連不上雲端，先存在這台電腦', local: '沒有連上雲端，只存在這台電腦', error: '雲端存檔失敗，先存在這台電腦' }[m] || '連線中…'; });
    if (window.claude && window.claude.use) window.claude.use('downloads').then(d => { DL = d; }, () => {});
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
})();
