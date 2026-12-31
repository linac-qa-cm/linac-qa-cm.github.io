/* L2 年度的畫面：表格零件都用 app.js 的，這裡只放欄位怎麼排，還有歷次要列哪些。 */
(function (root) {
  'use strict';
  const { PH, EL, FS, CONE, WF, MU, RF, ISO, AX } = root.L2Y, F = 'l2y', D = 'L2Y';

  function html(h) {
    const { sec, kit, klg, kc, tbl, hd, tr, txt, inp, one, out, say, bas, bases, outs, pan, line, yn, pick, note } = h, b = k => bas(k, D), dash = say(''), Y2 = [['Y', '正常'], ['N', '不正常']];
    const fac = (es, ks, zero, src, pre, sk) => `<div class="cols c${es.length}">${es.map(e => pan(tbl(hd(['讀數 <i>nC</i>', 'Ratio', 'Reference', 'Error <i>%</i>'], e + (sk ? `<span class="sk" data-sk="add_${e}"></span>` : '')), '<tbody>' + tr('10*10', [inp(F, `${zero}.${e}`, `${e} 10*10 讀數`), say('1'), dash, dash], 'sub') + ks.map(k => tr(`${k}*${k}`, [inp(F, `${src}.${e}.${k}`, `${e} ${k}*${k} 讀數`), out(`${src}r.${e}.${k}`), b(`${pre}_${e}_${k}`), out(`${src}e.${e}.${k}`)])).join('') + '</tbody>', sk ? 74 : 60) + (sk ? '' : `<p class="maxi" data-tip="by90.${e}"></p><p class="maxi ask" data-tip="ask90.${e}"></p>`))).join('')}</div>`;
    return [
      sec('y0', '儀器與溫壓', '同一天有 L2 月報就自動帶進來', kit(F) + klg('bga')) + '<div class="cols c2">' +
      sec('y1', 'A3-19 ~ A3-21 輻射旋轉中心', '直徑 mm', tbl(hd(['直徑', '容許值']), '<tbody>' + ISO.map(([k, t, lim]) => tr(t.replace('輻射旋轉中心', ''), [txt(F, 'iso.' + k, t, `<${lim}.0`), say(`${lim} 以下`)])).join('') + '</tbody>', 130)) +
      sec('y2', 'A3-22 / A3-24 安全', '功能正常', line('區域監測器', yn('area', Y2)) + line('安全連鎖（門、緊急停止、臨時中斷）', yn('lock', Y2))) + '</div>' +
      sec('y3', 'A3-23 治療床位移', 'cm，差 2 mm 以下。填起點和移動後的讀值，VRT 負號是床往下', '', 'bare', '<span class="mx">最大誤差 <b><output data-o="cmax"></output> mm</b></span>') +
      `<div class="cols c3">${Object.keys(AX).map(a => pan(tbl(hd(['讀值', '差'], a), '<tbody>' + tr('起點', [inp(F, `ct.${a}.o`, `${a} 起點`), dash], 'sub') + AX[a].map((v, i) => tr(`移 ${v > 0 ? '+' : ''}${v}`, [inp(F, `ct.${a}.v.${i}`, `${a} 移動 ${v} cm 後的讀值`), out(`cd.${a}.${i}`)])).join('') + '</tbody>', 70))).join('')}</div>`,

      sec('y4', 'A3-25 光子照野因子', 'SAD 100 cm，深度 10 cm，100 MU，2% 以下', '', 'bare') + kc('g', fac(PH, FS, 's0', 's', 'sf')) +
      `<section class="pan"><h2><b>SAD 90 cm 重測</b><small>30*30 超出 2% 時才量，改用這裡的誤差判定，會印在 A3-25 下面。Reference 是 Pinnacle 用同一塊假體算的</small></h2>${tbl(hd(['10*10 <i>nC</i>', '30*30 <i>nC</i>', 'Ratio', 'Reference', 'Error <i>%</i>']), '<tbody>' + PH.map(e => tr(e, [inp(F, `rt.${e}.a`, `${e} SAD 90 重測 10*10 讀數`), inp(F, `rt.${e}.b`, `${e} SAD 90 重測 30*30 讀數`), out('rtr.' + e), b('s9_' + e), out('rte.' + e)])).join('') + '</tbody>', 60)}</section>` +
      sec('y5', 'A3-26 電子錐因子', 'SSD 100 cm，dmax，100 MU，2% 以下', '', 'bare') + kc('a', fac(EL, CONE, 'k0', 'k', 'kf', 1)) +
      '<div class="cols c2"><div>' + kc('g', sec('y10', 'A3-28 穿透因子', 'SAD 100，深度 10 cm，FS 10*10，100 MU，2% 以下', tbl(hd(PH), '<tbody>' + tr('Tray <i>nC</i>', PH.map(e => inp(F, 'ty.' + e, `${e} Tray 讀數`))) + tr('Open <i>nC</i>', PH.map(e => inp(F, 'tn.' + e, `${e} Open 讀數`))) + outs('Tray Factor', 'tf.', PH) + bases('Reference', 'tf_', PH, D) + outs('Error <i>%</i>', 'te.', PH, 'res') + '</tbody>', 96, 'col'))) + '</div><div>' +
      kc('g', sec('y11', 'A3-29 楔形濾器', '60° Wedge，SAD 100，深度 10 cm，100 MU，2% 以下', PH.map(e => tbl(hd(WF.map(f => `${f}*${f}`), e), '<tbody>' + tr('Open 10*10 <i>nC</i>', [inp(F, 'w0.' + e, `${e} 楔形 Open 10*10 讀數`), dash, dash], 'sub') + tr('Wedge <i>nC</i>', WF.map(f => inp(F, `w.${e}.${f}`, `${e} ${f}*${f} Wedge 讀數`))) + outs('Wedge Factor', `wr.${e}.`, WF) + bases('Reference', `wf_${e}_`, WF, D) + outs('Error <i>%</i>', `we.${e}.`, WF, 'res') + '</tbody>', 112)).join(''))) + '</div></div><p class="how">灰字是 A3-25 的 10*10 讀數，擺位一樣所以先沿用；有重量就直接打。</p>',

      `<section class="pan" id="s-tank"><h2><b>水箱檔</b><small>電子：PDI 先 shift −1.2 mm，再轉 PDD</small>${pick('讀水箱 .mcc')}</h2><div id="tank"></div></section>` + sec('y6', 'A3-27 光子、電子深度劑量比', 'SSD 100，FS 10*10，2% 或 2 mm 以下', '', 'bare') + `<div class="cols c2">${pan(tbl(hd(PH, 'Photon'), '<tbody>' + tr('Quality I', PH.map(e => inp(F, 'q.' + e, `${e} Quality I`))) + bases('Reference', 'q_', PH, D) + outs('Error <i>%</i>', 'qe.', PH, 'res') + '</tbody>', 100, 'col') + '<p class="tip" data-tip="q"></p>')}${pan(tbl(hd(EL, 'Electron'), '<tbody>' + tr('R80 <i>mm</i>', EL.map(e => inp(F, 'r80.' + e, `${e} R80`))) + bases('Reference', 'rd_', EL, D) + outs('Error <i>mm</i>', 're.', EL, 'res') + '</tbody>', 100, 'col'))}</div><section class="pan"><h2><b>重做深度劑量基準</b><small>按「完成存檔」才會換，從下一次年度開始用</small></h2><div id="ynb"></div></section><section class="pan"><div class="line"><span>水箱撤掉後重測 2D array，填當天的月報。月報的基準也在那裡換</span><button class="btn sm" data-next="" type="button">填當天的月報</button></div></section>`,

      sec('y7', 'A3-30 監測游離腔線性', 'SAD 100 cm，深度 10 cm，以 100 MU 為基準，2% 以下', '', 'bare') + `<div class="cols k-g c2">${PH.map(e => pan(tbl(hd(['讀數 <i>nC</i>', 'Ratio', 'Error <i>%</i>'], e), '<tbody>' + MU.map((m, i) => tr(`${m} MU`, [inp(F, `lin.${e}.${i}`, `${e} ${m} MU 讀數`), out(`mr3.${e}.${i}`), out(`me2.${e}.${i}`)])).join('') + '</tbody>', 70))).join('')}</div>` +
      sec('y8', 'A3-31 葉片穿透率', '深度 5 cm，100 MU，參考值 +0.5% 以下。Open 是月報 5 cm 的讀數', '', 'bare') +
      `<div class="cols k-b c2">${PH.map(e => pan(tbl(hd(['讀數 <i>nC</i>', '穿透率', 'Reference', 'Error'], e), '<tbody>' + tr('Open', [inp(F, `tr.${e}.o`, `${e} Open 讀數`), dash, dash, dash], 'sub') + ['a', 'b'].map((k, i) => tr('X' + (i + 1), [inp(F, `tr.${e}.${k}`, `${e} X${i + 1} 讀數`), out(`tr${k}.${e}`), b(`t${k}_${e}`), out(`e${k}.${e}`)])).join('') + '</tbody>', 52))).join('')}</div>` +
      sec('y9', 'A3-32 葉片位置再現性', '方格紙 mm，兩次相差 1 mm 以下', tbl(`<thead><tr><th rowspan="2">照野</th><th colspan="2">第 1 次</th><th colspan="2" class="gl">第 2 次</th><th colspan="2" class="gl">差</th></tr><tr>${[0, 1, 2].map(i => `<th${i ? ' class="gl"' : ''}>X1</th><th>X2</th>`).join('')}</tr></thead>`,
        '<tbody>' + RF.map(f => tr(`${f}×${f}`, [0, 1, 2, 3].map(i => inp(F, `rep.${f}.${i}`, `${f}×${f} 第 ${i < 2 ? 1 : 2} 次 X${i % 2 + 1}`).replace('<td>', i === 2 ? '<td class="gl">' : '<td>')).concat([0, 1].map(i => out(`rd.${f}.${i}`).replace('<td>', i ? '<td>' : '<td class="gl">'))))).join('') + '</tbody>', 60)),
      note()
    ];
  }

  // 歷次：o(鍵, 名稱, 小數位, 標黃的差, 正負號, 基準鍵)、tx(名稱, 取值)
  const hist = (o, tx, kitRows) => [
    ['A3-25 光子照野因子', PH.flatMap(e => FS.map(k => o(`sr.${e}.${k}`, `${e} ${k}*${k}`, 3, .01, 0, `b.sf_${e}_${k}`)))], ['A3-26 電子錐因子', EL.flatMap(e => CONE.map(k => o(`kr.${e}.${k}`, `${e} ${k}*${k}`, 3, .01, 0, `b.kf_${e}_${k}`)))],
    ['A3-27 深度劑量', [...PH.map(e => o('q.' + e, `${e} Quality I`, 4, .01, 0, 'b.q_' + e)), ...EL.map(e => o('r80.' + e, `${e} R80 mm`, 2, 1, 0, 'b.rd_' + e))]],
    ['A3-28 穿透因子', PH.map(e => o('tf.' + e, e, 3, .01, 0, 'b.tf_' + e))], ['A3-29 楔形因子', PH.flatMap(e => WF.map(k => o(`wr.${e}.${k}`, `${e} ${k}*${k}`, 3, .01, 0, `b.wf_${e}_${k}`)))],
    ['A3-31 葉片穿透率 %', PH.flatMap(e => ['a', 'b'].map((k, i) => o(`tr${k}.${e}`, `${e} X${i + 1}`, 2, .25, 0, `b.t${k}_${e}`)))], ['A3-30 線性 Ratio', PH.flatMap(e => MU.map((m, i) => o(`mr3.${e}.${i}`, `${e} ${m} MU`, 3, .01)).filter((_, i) => i !== 2))],
    ['機械', [...ISO.map(([k, t]) => tx(t.replace('輻射旋轉中心', '').replace(/^A3-\d+ /, '') + ' mm', r => String(r.iso[k]).replace(/mm/i, '').trim())), o('cmax', '治療床最大 mm', 1, 1), ...RF.flatMap(f => [0, 1].map(i => o(`rd.${f}.${i}`, `再現性 ${f}×${f} X${i + 1} mm`, 1, .5)))]], ['儀器', kitRows]
  ];

  root.L2YView = { html, hist };
})(window);
