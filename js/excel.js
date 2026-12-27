/* 做 .xlsx：不用外掛，表頭有底色、有格線、固定首欄與表頭。 */
(function (root) {
  'use strict';
  const X = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zip(list) {
    const E = new TextEncoder(), out = [], dir = []; let at = 0, dl = 0;
    list.forEach(([name, text]) => {
      const n = E.encode(name), b = E.encode(text), c = crc(b), h = new DataView(new ArrayBuffer(30)), d = new DataView(new ArrayBuffer(46));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x800, 2], [8, 0, 2], [10, 0, 2], [12, 0x5a21, 2], [14, c, 4], [18, b.length, 4], [22, b.length, 4], [26, n.length, 2], [28, 0, 2]].forEach(([o, v, s]) => (s === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true)));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x800, 2], [10, 0, 2], [12, 0, 2], [14, 0x5a21, 2], [16, c, 4], [20, b.length, 4], [24, b.length, 4], [28, n.length, 2], [42, at, 4]].forEach(([o, v, s]) => (s === 4 ? d.setUint32(o, v, true) : d.setUint16(o, v, true)));
      out.push(new Uint8Array(h.buffer), n, b); dir.push(new Uint8Array(d.buffer), n); at += 30 + n.length + b.length; dl += 46 + n.length;
    });
    const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, list.length, true); e.setUint16(10, list.length, true); e.setUint32(12, dl, true); e.setUint32(16, at, true);
    const all = [...out, ...dir, new Uint8Array(e.buffer)], r = new Uint8Array(all.reduce((a, b) => a + b.length, 0)); let p = 0; all.forEach(b => { r.set(b, p); p += b.length; }); return r;
  }
  const col = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
  // 樣式：0 一般、1 表頭、2 段落標題、3 左邊的名稱、4 數值、5 說明文字
  const STYLE = `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Microsoft JhengHei"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Microsoft JhengHei"/></font><font><b/><sz val="11"/><name val="Microsoft JhengHei"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F3A5F"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EDF3"/></patternFill></fill></fills><borders count="2"><border/><border>${['left', 'right', 'top', 'bottom'].map(s => `<${s} style="thin"><color rgb="FFC9D1DA"/></${s}>`).join('')}</border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="6">${[[0, 0, 0, ''], [1, 2, 1, 'center'], [2, 3, 1, 'left'], [0, 0, 1, 'left'], [0, 0, 1, 'center'], [0, 0, 1, 'left']].map(([f, l, b, a], i) => `<xf numFmtId="0" fontId="${f}" fillId="${l}" borderId="${b}" xfId="0" applyFont="1" applyFill="1" applyBorder="1"${a ? ` applyAlignment="1"><alignment horizontal="${a}" vertical="center"${i === 5 ? ' wrapText="1"' : ''}/></xf>` : '/>'}`).join('')}</cellXfs></styleSheet>`;
  // sheets：[{ name, w:[欄寬], fix:固定幾欄, rows:[[樣式, 值, 值…]] }]，第一列是表頭；樣式 'h' 表頭、's' 段落、'd' 資料、't' 文字表
  function build(sheets) {
    const sheet = s => {
      const n = Math.max(...s.rows.map(r => r.length - 1));
      const rows = s.rows.map(([k, ...v], i) => `<row r="${i + 1}" ht="20" customHeight="1">${Array.from({ length: n }, (_, j) => {
        const x = v[j], st = k === 'h' ? 1 : k === 's' ? 2 : k === 't' ? 5 : j ? 4 : 3, ref = col(j) + (i + 1);
        if (x === undefined || x === null || x === '' || (typeof x === 'number' && !isFinite(x))) return `<c r="${ref}" s="${st}"/>`;
        return typeof x === 'number' ? `<c r="${ref}" s="${st}"><v>${x}</v></c>` : `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${X(x)}</t></is></c>`; }).join('')}</row>`).join('');
      const f = s.fix || 0;
      return `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ${f ? `xSplit="${f}" ` : ''}ySplit="1" topLeftCell="${col(f)}2" activePane="${f ? 'bottomRight' : 'bottomLeft'}" state="frozen"/></sheetView></sheetViews><cols>${Array.from({ length: n }, (_, j) => `<col min="${j + 1}" max="${j + 1}" width="${s.w[j] || s.w[s.w.length - 1]}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData></worksheet>`;
    };
    const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006/', C = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    return zip([
      ['[Content_Types].xml', `${H}<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${C}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${C}styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${C}worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', `${H}<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${H}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${sheets.map((s, i) => `<sheet name="${X(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="${P}relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', H + STYLE], ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, H + sheet(s)])]);
  }
  root.Excel = { build };
})(window);
