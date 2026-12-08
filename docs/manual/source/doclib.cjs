// Building blocks for the PharmAxis user manual (docx 9.x)
const fs = require('fs');
const path = require('path');
const D = require('docx');
const {
  Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle,
  AlignmentType, HeadingLevel, PageBreak, VerticalAlign, TableLayoutType,
} = D;

const C = {
  e950: '06201A', e900: '0B2E24', e800: '0F3D30', e700: '14533F', e600: '1B6650', e500: '2A8466', e100: 'DBEBE3', e50: 'EEF6F1',
  g700: '8A6A2C', g600: 'A8843F', g500: 'C9A85C', g300: 'E8CF8F', g100: 'F5EBD1', g50: 'FBF6E9',
  cloud: 'F6F3EC', ink: '13231D', ink2: '3A4943', grey: '6B7671', line: 'D9D4C7', orange: 'D9480F', orange50: 'FDF0E9', blue50: 'EEF3FA', blue: '2F5E9E',
};
const FONT_H = 'Cambria';
const FONT_B = 'Calibri';
const TEXT_W = 9638; // A4 (11906) minus 2 x 1134 margins
const IMG_DIR = path.join(__dirname, 'img');
const DIMS = JSON.parse(fs.readFileSync(path.join(__dirname, 'dims.json'), 'utf8'));

let figNo = 0;
let listInstance = 0;
const usedFigs = [];

// Inline markup: **bold**, `code`, _italic_
function runs(text, base = {}) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|_[^_]+_)/g;
  let last = 0; let m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), ...base }));
    const t = m[0];
    if (t.startsWith('**')) out.push(new TextRun({ text: t.slice(2, -2), bold: true, ...base }));
    else if (t.startsWith('`')) out.push(new TextRun({ text: t.slice(1, -1), font: 'Consolas', size: (base.size || 21) - 2, color: C.e700, ...base, ...{ font: 'Consolas' } }));
    else out.push(new TextRun({ text: t.slice(1, -1), italics: true, ...base }));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), ...base }));
  return out;
}

const headings = [];
function mark(t, level) { const id = 'toc_' + (headings.length + 1); headings.push({ id, text: t, level }); return [new D.Bookmark({ id, children: [new TextRun(t)] })]; }
const H1 = (t, opts = {}) => [new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: opts.noBreak ? false : true, children: mark(t, 1) })];
const H2 = (t) => [new Paragraph({ heading: HeadingLevel.HEADING_2, children: mark(t, 2) })];
const H3 = (t) => [new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] })];
const P = (t, opts = {}) => [new Paragraph({ children: runs(t, opts.run || {}), spacing: { after: 120 }, alignment: opts.align, keepNext: opts.keepNext })];
const Lead = (t) => [new Paragraph({ children: runs(t, { size: 24, color: C.ink2 }), spacing: { after: 200 } })];

function Steps(items) {
  const inst = ++listInstance;
  return items.map((t, i) => new Paragraph({ numbering: { reference: 'steps', level: 0, instance: inst }, children: runs(t), spacing: { after: 80 }, keepLines: true }));
}
function Bullets(items, level = 0) {
  const out = [];
  for (const t of items) {
    if (Array.isArray(t)) out.push(...Bullets(t, level + 1));
    else out.push(new Paragraph({ numbering: { reference: 'bullets', level }, children: runs(t), spacing: { after: 60 } }));
  }
  return out;
}

const KINDS = {
  note: { label: 'Note', bar: C.e600, bg: C.e50, color: C.e800 },
  tip: { label: 'Good practice', bar: C.g500, bg: C.g50, color: C.g700 },
  warn: { label: 'Important', bar: C.orange, bg: C.orange50, color: 'A8380B' },
  diff: { label: 'Web and Android', bar: C.blue, bg: C.blue50, color: C.blue },
  example: { label: 'Illustrative example', bar: C.g600, bg: C.cloud, color: C.g700 },
  gap: { label: 'Not available in this version', bar: '8A8F8C', bg: 'F1F1EF', color: '4A504D' },
  verify: { label: 'How to verify', bar: C.e500, bg: 'F3F8F5', color: C.e700 },
};
function Callout(kind, title, body) {
  const k = KINDS[kind];
  const paras = [new Paragraph({ children: [new TextRun({ text: (title ? `${k.label} — ${title}` : k.label).toUpperCase(), bold: true, size: 17, color: k.color, characterSpacing: 20 })], spacing: { after: 60 }, keepNext: true })];
  const lines = Array.isArray(body) ? body : [body];
  lines.forEach((l, i) => {
    if (l.startsWith('- ')) paras.push(new Paragraph({ numbering: { reference: 'bullets', level: 0 }, children: runs(l.slice(2), { size: 20 }), spacing: { after: 40 } }));
    else paras.push(new Paragraph({ children: runs(l, { size: 20 }), spacing: { after: i === lines.length - 1 ? 0 : 80 } }));
  });
  const nb = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  return [new Table({
    width: { size: TEXT_W, type: WidthType.DXA }, columnWidths: [TEXT_W], layout: TableLayoutType.FIXED,
    rows: [new TableRow({ cantSplit: true, children: [new TableCell({
      width: { size: TEXT_W, type: WidthType.DXA },
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: k.bg },
      borders: { top: nb, bottom: nb, right: nb, left: { style: BorderStyle.SINGLE, size: 24, color: k.bar } },
      margins: { top: 120, bottom: 120, left: 220, right: 200 },
      children: paras,
    })] })],
  }), new Paragraph({ spacing: { after: 80 }, children: [] })];
}

// Figure with caption and optional marker key
function Fig(name, caption, keys = [], opts = {}) {
  const file = path.join(IMG_DIR, name + '.jpg');
  if (!fs.existsSync(file)) throw new Error('missing image ' + name);
  usedFigs.push(name);
  const [w, h] = DIMS[name];
  const maxW = opts.width || 620; // px at 96 dpi; text width = 6.69in = 642px
  let dw = maxW; let dh = Math.round((h / w) * dw);
  const maxH = opts.maxH || 560;
  if (dh > maxH) { dh = maxH; dw = Math.round((w / h) * dh); }
  figNo++;
  const out = [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60 },
      children: [new ImageRun({ type: 'jpg', data: fs.readFileSync(file), transformation: { width: dw, height: dh },
        altText: { title: `Figure ${figNo}`, description: caption, name } })] }),
    new Paragraph({ style: 'Caption', alignment: AlignmentType.CENTER, keepNext: keys.length > 0,
      children: [new TextRun({ text: `Figure ${figNo}. `, bold: true, color: C.e700 }), ...runs(caption)] }),
  ];
  if (keys.length) out.push(...KeyTable(keys));
  else out.push(new Paragraph({ spacing: { after: 60 }, children: [] }));
  return out;
}
// Marker key: numbered orange badges with explanations
function KeyTable(keys) {
  const w1 = 560; const w2 = TEXT_W - w1 - 400;
  const nb = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const thin = { style: BorderStyle.SINGLE, size: 4, color: 'ECE8DE' };
  const rows = keys.map((k, i) => new TableRow({ cantSplit: true, children: [
    new TableCell({ width: { size: w1, type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP, borders: { top: nb, left: nb, right: nb, bottom: i === keys.length - 1 ? nb : thin },
      margins: { top: 50, bottom: 50, left: 80, right: 80 },
      children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: ` ${i + 1} `, bold: true, color: 'FFFFFF', size: 18, shading: { type: ShadingType.CLEAR, color: 'auto', fill: C.orange } })] })] }),
    new TableCell({ width: { size: w2, type: WidthType.DXA }, borders: { top: nb, left: nb, right: nb, bottom: i === keys.length - 1 ? nb : thin },
      margins: { top: 50, bottom: 50, left: 80, right: 80 },
      children: [new Paragraph({ children: runs(k, { size: 19 }) })] }),
  ] }));
  return [new Table({ width: { size: w1 + w2, type: WidthType.DXA }, columnWidths: [w1, w2], alignment: AlignmentType.CENTER, layout: TableLayoutType.FIXED, rows }),
    new Paragraph({ spacing: { after: 140 }, children: [] })];
}

// Generic data table. widths in relative units.
function Tbl(headers, rows, rel, opts = {}) {
  const total = rel.reduce((a, b) => a + b, 0);
  const widths = rel.map((r) => Math.floor((r / total) * TEXT_W));
  widths[widths.length - 1] += TEXT_W - widths.reduce((a, b) => a + b, 0);
  const border = { style: BorderStyle.SINGLE, size: 4, color: C.line };
  const borders = { top: border, bottom: border, left: border, right: border };
  const size = opts.size || 18;
  const head = new TableRow({ tableHeader: true, cantSplit: true, children: headers.map((h, i) => new TableCell({
    width: { size: widths[i], type: WidthType.DXA }, borders, shading: { type: ShadingType.CLEAR, color: 'auto', fill: C.e800 },
    margins: { top: 70, bottom: 70, left: 100, right: 100 },
    children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, color: 'FFFFFF', size })] })] })) });
  const body = rows.map((r, ri) => new TableRow({ cantSplit: true, children: r.map((c, i) => new TableCell({
    width: { size: widths[i], type: WidthType.DXA }, borders,
    shading: { type: ShadingType.CLEAR, color: 'auto', fill: opts.noHead && i === 0 ? C.e50 : (ri % 2 ? C.cloud : 'FFFFFF') },
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: String(c).split('\n').map((line) => new Paragraph({ children: runs(line, { size, bold: opts.boldFirst && i === 0 ? true : undefined }) })) })) }));
  return [new Table({ width: { size: TEXT_W, type: WidthType.DXA }, columnWidths: widths, layout: TableLayoutType.FIXED, rows: opts.noHead ? body : [head, ...body] }),
    new Paragraph({ spacing: { after: 120 }, children: [] })];
}

const Break = () => [new Paragraph({ children: [new PageBreak()] })];
const Spacer = (n = 120) => [new Paragraph({ spacing: { after: n }, children: [] })];

// Workflow "at a glance" block
function Glance(rows) {
  return Tbl(['', ''], rows, [26, 74], { boldFirst: true, size: 19, noHead: true });
}

module.exports = { headings, D, C, FONT_H, FONT_B, TEXT_W, runs, H1, H2, H3, P, Lead, Steps, Bullets, Callout, Fig, KeyTable, Tbl, Break, Spacer, Glance, usedFigs, figCount: () => figNo };
