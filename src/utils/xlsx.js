// A small writer for .xlsx files (Google Sheets, Excel, LibreOffice): a zip of
// XML files. Only what exportSheet.js needs: styles, formulas, frozen rows,
// filters and green / red numbers.
//
// buildXlsx([{ name, tab, widths, rows, freeze, filter, signed }]) → Uint8Array
//   widths  column widths in characters
//   rows    [{ height, cells }], a cell is null or { v, f, s }:
//           v value (string or number), f formula (v is then its result),
//           s style { font, size, bold, color, fill, line, align, format }
//   freeze  { rows, cols } kept in view
//   filter  range with filter buttons, "A2:N20"
//   signed  { ranges, up, down }: colours for numbers above / below zero

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
// Control characters aren't allowed in XML at all, so one in a note would
// make the whole file unreadable.
// eslint-disable-next-line no-control-regex
const BAD = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g;
const esc = (text) => String(text).replace(BAD, '').replace(/[&<>"]/g, (c) => ESC[c]);
const argb = (hex) => `FF${hex.slice(1).toUpperCase()}`;

// 0 → A, 26 → AA
export function colName(index) {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

// A list that hands out one index per different entry.
function table(first = []) {
  const list = [...first];
  const index = new Map(list.map((x, i) => [x, i]));
  return {
    list,
    id(entry) {
      if (!index.has(entry)) { index.set(entry, list.length); list.push(entry); }
      return index.get(entry);
    },
  };
}

function styleBook() {
  const fontXml = ({ font = 'Arial', size = 10, bold, color }) =>
    `<font>${bold ? '<b/>' : ''}<sz val="${size}"/>${color ? `<color rgb="${argb(color)}"/>` : ''}<name val="${esc(font)}"/></font>`;
  const fonts = table([fontXml({})]);
  const fills = table(['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']);
  const borders = table(['<border><left/><right/><top/><bottom/><diagonal/></border>']);
  const formats = table();
  const xfs = table(['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']);
  const dxfs = table();
  return {
    id(s) {
      if (!s) return 0;
      const font = fonts.id(fontXml(s));
      const fill = s.fill ? fills.id(`<fill><patternFill patternType="solid"><fgColor rgb="${argb(s.fill)}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
      const border = s.line ? borders.id(`<border><left/><right/><top/><bottom style="thin"><color rgb="${argb(s.line)}"/></bottom><diagonal/></border>`) : 0;
      const format = s.format ? 164 + formats.id(s.format) : 0;
      return xfs.id(
        `<xf numFmtId="${format}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">`
        + `<alignment horizontal="${s.align || 'left'}" vertical="center"/></xf>`
      );
    },
    colorRule: (color) => dxfs.id(`<dxf><font><color rgb="${argb(color)}"/></font></dxf>`),
    xml() {
      const group = (tag, list) => `<${tag} count="${list.length}">${list.join('')}</${tag}>`;
      const numFmts = formats.list.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`);
      return `${HEAD}<styleSheet xmlns="${NS}">${numFmts.length ? group('numFmts', numFmts) : ''}${group('fonts', fonts.list)}${group('fills', fills.list)}${group('borders', borders.list)}`
        + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
        + `${group('cellXfs', xfs.list)}<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>${group('dxfs', dxfs.list)}</styleSheet>`;
    },
  };
}

function cellXml(cell, ref, styles, strings) {
  if (!cell) return '';
  const { v, f, s } = cell;
  const start = `<c r="${ref}" s="${styles.id(s)}"`;
  const formula = f ? `<f>${esc(f)}</f>` : '';
  if (typeof v === 'number' && Number.isFinite(v)) return `${start}>${formula}<v>${v}</v></c>`;
  const text = v == null || typeof v === 'number' ? '' : String(v);
  if (f) return `${start} t="str">${formula}<v>${esc(text)}</v></c>`;
  return text ? `${start} t="s"><v>${strings.id(text)}</v></c>` : `${start}/>`;
}

function sheetXml(sheet, first, styles, strings) {
  const { widths = [], rows, freeze, filter, signed, tab } = sheet;
  let pane = '';
  if (freeze) {
    const { rows: y = 0, cols: x = 0 } = freeze;
    const where = x && y ? 'bottomRight' : y ? 'bottomLeft' : 'topRight';
    pane = `<pane${x ? ` xSplit="${x}"` : ''}${y ? ` ySplit="${y}"` : ''} topLeftCell="${colName(x)}${y + 1}" activePane="${where}" state="frozen"/><selection pane="${where}"/>`;
  }
  const body = rows.map((row, r) => (
    `<row r="${r + 1}"${row.height ? ` ht="${row.height}" customHeight="1"` : ''}>${row.cells.map((c, i) => cellXml(c, `${colName(i)}${r + 1}`, styles, strings)).join('')}</row>`
  )).join('');
  let rules = '';
  if (signed?.ranges.length) {
    const rule = (operator, color, priority) =>
      `<cfRule type="cellIs" dxfId="${styles.colorRule(color)}" priority="${priority}" operator="${operator}"><formula>0</formula></cfRule>`;
    rules = signed.ranges.map((range, i) => (
      `<conditionalFormatting sqref="${range}">${rule('greaterThan', signed.up, i * 2 + 1)}${rule('lessThan', signed.down, i * 2 + 2)}</conditionalFormatting>`
    )).join('');
  }
  return `${HEAD}<worksheet xmlns="${NS}">${tab ? `<sheetPr><tabColor rgb="${argb(tab)}"/></sheetPr>` : ''}`
    + `<sheetViews><sheetView showGridLines="0" workbookViewId="0"${first ? ' tabSelected="1"' : ''}>${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`
    + `${widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : ''}`
    + `<sheetData>${body}</sheetData>${filter ? `<autoFilter ref="${filter}"/>` : ''}${rules}</worksheet>`;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// { path: text } → an uncompressed zip.
function zip(files) {
  const encoder = new TextEncoder();
  const chunks = [];
  const directory = [];
  let offset = 0;
  const record = (size, write) => {
    const view = new DataView(new ArrayBuffer(size));
    write(view);
    return new Uint8Array(view.buffer);
  };
  for (const [path, text] of Object.entries(files)) {
    const name = encoder.encode(path);
    const data = encoder.encode(text);
    // The fields both records share: version, flags (UTF-8 names), method, time, date, crc, sizes.
    const shared = (view, at) => {
      view.setUint16(at, 20, true);
      view.setUint16(at + 2, 0x0800, true);
      view.setUint16(at + 8, 0x21, true); // 1 January 1980, zip's first day
      view.setUint32(at + 10, crc32(data), true);
      view.setUint32(at + 14, data.length, true);
      view.setUint32(at + 18, data.length, true);
      view.setUint16(at + 22, name.length, true);
    };
    chunks.push(record(30, (view) => { view.setUint32(0, 0x04034b50, true); shared(view, 4); }), name, data);
    const at = offset;
    directory.push(record(46, (view) => {
      view.setUint32(0, 0x02014b50, true);
      view.setUint16(4, 20, true);
      shared(view, 6);
      view.setUint32(42, at, true);
    }), name);
    offset += 30 + name.length + data.length;
  }
  const size = directory.reduce((sum, c) => sum + c.length, 0);
  const count = directory.length / 2;
  const end = record(22, (view) => {
    view.setUint32(0, 0x06054b50, true);
    view.setUint16(8, count, true);
    view.setUint16(10, count, true);
    view.setUint32(12, size, true);
    view.setUint32(16, offset, true);
  });
  const out = new Uint8Array(offset + size + end.length);
  let pos = 0;
  for (const c of [...chunks, ...directory, end]) { out.set(c, pos); pos += c.length; }
  return out;
}

export function buildXlsx(sheets) {
  const styles = styleBook();
  const strings = table();
  const files = {};
  sheets.forEach((sheet, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(sheet, i === 0, styles, strings);
  });
  files['xl/styles.xml'] = styles.xml();
  files['xl/sharedStrings.xml'] = `${HEAD}<sst xmlns="${NS}">${strings.list.map((t) => `<si><t xml:space="preserve">${esc(t)}</t></si>`).join('')}</sst>`;
  // Excel keeps every filter as a hidden name too.
  const names = sheets.map((s, i) => (s.filter
    ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${esc(s.name)}'!${s.filter.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>`
    : '')).join('');
  files['xl/workbook.xml'] = `${HEAD}<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>`
    + sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')
    + `</sheets>${names ? `<definedNames>${names}</definedNames>` : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
  const rels = (list) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
  files['xl/_rels/workbook.xml.rels'] = rels([
    ...sheets.map((_, i) => ['worksheet', `worksheets/sheet${i + 1}.xml`]), ['styles', 'styles.xml'], ['sharedStrings', 'sharedStrings.xml'],
  ]);
  files['_rels/.rels'] = rels([['officeDocument', 'xl/workbook.xml']]);
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  files['[Content_Types].xml'] = `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`
    + `<Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/>`
    + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}.worksheet+xml"/>`).join('')
    + `<Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${type}.sharedStrings+xml"/></Types>`;
  return zip(files);
}
