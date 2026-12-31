/* 這次有調機：直接調機器、基準沒換也要留下紀錄。只存在報告裡，不動基準；PDF 只有總評多一句。
   rep.tune = { on: 'Y'|'N'|'', by: [名字], why, v: { out|en|fs: { 能量: { on, a: 調前, b: 調後（空白＝用現在算出來的） } } } } */
(function (root) {
  'use strict';
  const C = root.Calc || require('./calc.js'), { num, ok, rnd, fix } = C;
  const KIND = [['out', '輸出劑量', ''], ['en', '水箱調能量', '能量'], ['fs', '水箱調平坦對稱', '平坦對稱']];
  const LIM = 1;                                            // 跟上次差超過 1% 就問
  const bare = v => String(v ?? '').trim() === '', pc = s => num(String(s ?? '').replace('%', ''));

  // 要用到才放進報告，沒調機的報告不會多東西
  function open(rep, E) {
    const t = rep.tune = Object.assign({ on: '', by: [], why: '', v: {} }, rep.tune);
    KIND.forEach(([k]) => { t.v[k] = t.v[k] || {}; E.forEach(e => { t.v[k][e] = Object.assign({ on: '', a: '', b: '' }, t.v[k][e]); }); });
    return t;
  }
  const on = rep => !!rep.tune && rep.tune.on === 'Y';

  // 現在算出來的誤差（%），調後沒有自己填就用這個
  function live(rep, o, k, e) {
    const get = x => { const v = pc(o[x]); return ok(v) ? v : NaN; }, f = v => (ok(v) ? fix(v, 2) : ''), x = /E$/.test(e);
    if (/Y$/.test(rep.m)) return k === 'en' ? f(get((x ? 're.' : 'qe.') + e)) : '';
    if (k === 'out') return f(get('err.' + e));
    if (k === 'en') return f(x ? get('de1.' + e) : [get('te.' + e), get('pe.' + e)].find(ok));
    const l = (e === '6FFF' ? ['6FFF', '8FFF'] : [e]).flatMap(q => ['fx', 'fy', 'sx', 'sy'].map(s => get(`fe.${q}.${s}`))).filter(ok);
    return l.length ? f(l.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a))) : '';
  }
  // 勾選的項目 → [{ k, e, a, b }]，b 沒填就是現在的值
  function items(rep, o) {
    if (!on(rep)) return []; const v = rep.tune.v || {};
    return KIND.flatMap(([k]) => Object.entries(v[k] || {}).filter(([, x]) => x.on).map(([e, x]) => ({ k, e, a: String(x.a ?? '').trim(), b: bare(x.b) ? live(rep, o || {}, k, e) : String(x.b).trim() })));
  }
  const pct = s => (ok(pc(s)) ? String(s).replace('%', '').trim() + '%' : s), full = x => !bare(x.a) && !bare(x.b) && !(ok(pc(x.a)) && pc(x.a) === pc(x.b));

  // L2 年度的 R80 差是 mm，其他都是 %
  const unit = (rep, k, e) => (rep.m === 'L2Y' && k === 'en' && /E$/.test(e) ? ' mm' : '%'), say = (rep, x, w) => { const u = unit(rep, x.k, x.e), s = x[w]; return u === '%' ? pct(s) : ok(num(s)) ? String(s).trim() + u : s; };

  // 總評那一句，照平常的寫法：因…，調整6X，從1.97%到0.80%
  function text(rep, o) {
    const l = items(rep, o); if (!l.length) return ''; let tank = 0;
    const p = KIND.flatMap(([k, , t]) => {
      const a = l.filter(x => x.k === k), g = [...a.filter(full).map(x => `${x.e}${t}，從${say(rep, x, 'a')}到${say(rep, x, 'b')}`)], r = a.filter(x => !full(x)).map(x => x.e); if (r.length) g.push(r.join('、') + t);
      return g.map(s => (k !== 'out' && !tank++ ? '架水箱' : '') + '調整' + s);
    }), w = String(rep.tune.why || '').trim().replace(/^因為?/, '').replace(/[，。；\s]+$/, '');
    return (w ? `因${w}，` : '') + p.join('，');
  }
  const join = (t, good) => (t ? t + '，' : '') + good;

  // 還缺什麼（完成存檔前列出來，不擋）
  function miss(rep, o) {
    if (!on(rep)) return []; const l = items(rep, o), r = [], bad = l.filter(x => x.k === 'out' && !full(x));
    if (!l.length) r.push('調機：還沒勾調了哪個能量'); if (!(rep.tune.by || []).length) r.push('調機：還沒選是誰調的');
    if (bad.length) r.push(`調機：${bad.map(x => x.e).join('、')} 的調前、調後還沒填，或兩個一樣`);
    return r;
  }

  // 還沒有這一格的時候，寫在總評裡的調機。有寫到調整就算：
  // items＝有寫前後數字的，tank＝架水箱調，loose＝只寫調了什麼 [{ t: 項目, e: [能量] }]，eng＝工程師調的，ref＝總評還寫了定為基準
  // 調整基準值、照野、雷射、治療床這些不是調機；「未調整」「建議調整」也不算
  const NUM = /調整\s*(\d+)\s*(X?FFF|X|E)\s*,?\s*從\s*([-+]?[\d.]+)\s*%?\s*(?:到|至|調到)\s*([-+]?[\d.]+)\s*%/gi, name = (n, x) => n + x.toUpperCase().replace('XFFF', 'FFF');
  const VERB = /調(?:整|校|機|降|低|高|升|回|過)|[微重]調/, NOT = /(?:未(?!達|符)|沒|無|不[需必用]|(?:^|[^避])免|需|待|建議|下次|如果|若)[^,。;]{0,8}$/, REF = /^[^,。;並且後再]{0,20}(?:基準|參考值|係數)/, OFF = /光?照?野|field ?size|葉片|MLC|雷射|床|十字|指示器|準直儀|旋轉臂/i;
  const WHAT = [['輸出劑量', /輸出|(?:^|[^度軸束])劑量/], ['能量', /PDD|TPR|深度劑量|[RrDd]\s?[58]0|(?:X|E|FFF|調整|調校)\s*的?能量/], ['平坦性', /平坦/], ['對稱性', /對稱/]];
  function old(rep) {
    const s = String(rep.note ?? '').normalize('NFKC').replace(/\s*\n\s*/g, ''); if (!s || (rep.tune && rep.tune.on)) return null;
    const l = [...s.matchAll(NUM)].map(m => ({ k: 'out', e: name(m[1], m[2]), a: m[3], b: m[4] })), tank = /架水箱[^。]*調/.test(s), loose = [];
    s.replace(NUM, '').split(/[,。;]/).forEach(c => {
      const m = VERB.exec(c); if (!m || NOT.test(c.slice(0, m.index)) || REF.test(c.slice(m.index + m[0].length))) return;
      const t = WHAT.filter(([, r]) => r.test(c)).map(x => x[0]), e = [...new Set([...c.matchAll(/(\d+)\s*(X?FFF|X|E)(?![a-z])/gi)].map(x => name(x[1], x[2])))];
      if (!t.length && !e.length && (/架水箱/.test(c) || OFF.test(c) || !/調機|機器|射束|profile|水箱|能量/i.test(c))) return;
      if (OFF.test(c) && !e.length && !/輸出|劑量|平坦|profile/i.test(c)) return;
      loose.push({ t: t.join('、') || (/profile/i.test(c) ? 'Profile' : ''), e });
    });
    return l.length || tank || loose.length ? { items: l, tank, loose, eng: s.split(/[,。;]/).some(c => /工程師/.test(c) && VERB.test(c)), ref: /(?:定|設|列|作)為[^。]*基準/.test(s) } : null;
  }

  /* 跟上一次量到的比：先扣掉游離腔係數換過的影響，扣掉前後都超過 1% 才算，免得把換係數當成調機
     now、was = { err: {能量: 誤差}, f: 係數 } */
  function jump(now, was, e) {
    const a = now.err[e], b = was.err[e]; if (!ok(a) || !ok(b) || Math.abs(a) > 10 || Math.abs(b) > 10) return NaN;
    const d = rnd(a - b, 2), k = ok(now.f) && ok(was.f) ? now.f / was.f : 1, c = rnd(((100 + a) / (100 + b) / k - 1) * 100, 2);
    return Math.abs(d) > LIM && Math.abs(c) > LIM && d * c > 0 ? d : NaN;
  }

  const api = { KIND, LIM, open, on, live, items, full, text, join, miss, old, jump, pct, pc, unit, say };
  root.Tune = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
