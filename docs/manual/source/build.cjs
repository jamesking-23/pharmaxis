// Assemble the PharmAxis User Manual
const fs = require('fs');
const path = require('path');
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle,
  AlignmentType, HeadingLevel, PageBreak, Header, Footer, PageNumber, TableOfContents, LevelFormat, TableLayoutType,
  VerticalAlign, HeightRule, InternalHyperlink, PageReference,
} = require('docx');
const L = require('./doclib.cjs');
const { C, FONT_H, FONT_B, TEXT_W, Tbl, H1, P } = L;

const VERSION = '1.1';
const DATE = '8 December 2026';
const OUT = process.argv[2] || path.join(__dirname, 'out', `PharmAxis-User-Manual-v${VERSION}.docx`);

const body = [
  ...require('./c1.cjs')(), ...require('./c2.cjs')(), ...require('./c3.cjs')(),
  ...require('./c4.cjs')(), ...require('./c5.cjs')(), ...require('./c6.cjs')(),
];

// ── Cover
const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const noB = { top: none, bottom: none, left: none, right: none };
const logo = fs.readFileSync('/home/user/pharmaxis/apps/web/public/icon-512.png');
const coverCell = (children, fill, height) => new TableRow({ height: { value: height, rule: HeightRule.EXACT }, children: [new TableCell({
  width: { size: TEXT_W, type: WidthType.DXA }, borders: noB, shading: { type: ShadingType.CLEAR, color: 'auto', fill },
  margins: { left: 700, right: 700, top: 500, bottom: 300 }, verticalAlign: VerticalAlign.TOP, children })] });
const cover = [
  new Table({ width: { size: TEXT_W, type: WidthType.DXA }, columnWidths: [TEXT_W], layout: TableLayoutType.FIXED, rows: [
    coverCell([
      new Paragraph({ spacing: { before: 600, after: 500 }, children: [new ImageRun({ type: 'png', data: logo, transformation: { width: 96, height: 96 } })] }),
      new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text: 'PHARMACY OPERATIONS PLATFORM', color: C.g300, size: 20, bold: true, characterSpacing: 60, font: FONT_B })] }),
      new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: 'PharmAxis', color: 'FFFFFF', size: 88, font: FONT_H, bold: true })] }),
      new Paragraph({ spacing: { after: 400 }, children: [new TextRun({ text: 'User Manual', color: C.g300, size: 56, font: FONT_H })] }),
      new Paragraph({ border: { top: { style: BorderStyle.SINGLE, size: 12, color: C.g500, space: 12 } }, spacing: { after: 120 }, children: [new TextRun({ text: 'Web application and Android app', color: 'FFFFFF', size: 26, font: FONT_B })] }),
      new Paragraph({ children: [new TextRun({ text: 'Inventory · Purchasing · Point of sale · Prescriptions · Finance · Reports · Compliance', color: C.e100, size: 20, font: FONT_B })] }),
    ], C.e800, 11200),
    coverCell([
      new Paragraph({ spacing: { before: 100, after: 60 }, children: [new TextRun({ text: `Version ${VERSION}`, bold: true, color: C.e800, size: 26, font: FONT_B })] }),
      new Paragraph({ children: [new TextRun({ text: DATE, color: C.ink2, size: 22, font: FONT_B })] }),
    ], C.g100, 1700),
  ] }),
];

// ── Document information
const info = [
  ...H1('Document information'),
  ...Tbl(['', ''], [
    ['Title', 'PharmAxis User Manual'],
    ['Document version', VERSION],
    ['Date of issue', DATE],
    ['Applies to', 'PharmAxis web application, December 2026 release with Help & Support\nPharmAxis for Android, version 0.1.0 (build 1) and later'],
    ['Audience', 'Pharmacy owners, administrators, branch managers, pharmacists, inventory officers, cashiers and accountants'],
    ['Status', 'Released'],
  ], [28, 72], { noHead: true, boldFirst: true, size: 20 }),
  ...P('**About the screenshots.** All screenshots were taken from the running application using a demonstration pharmacy. Names, products, amounts and document numbers in them are demonstration data. Numbered orange markers on screenshots are explained in the key beneath each figure. Your screens may differ slightly depending on your role, branch, browser and data.'),
  ...P('**Conventions.** Names of buttons, menus and fields are shown in **bold**. Menu paths are written **Inventory → Stock**. Permission codes are shown as `inventory.adjust`. Callouts mark notes, good practice, important warnings, differences between web and Android, illustrative examples, features not available in this version, and how to verify a result.'),
  ...P('**Scope.** This manual describes only what is implemented in the release above. Features that are not available are stated as such (Chapter 21). It does not give legal, tax or regulatory advice; confirm such requirements with the relevant authority.'),
  new Paragraph({ spacing: { before: 200, after: 100 }, children: [new TextRun({ text: 'Revision history', bold: true, size: 24, font: FONT_H, color: C.e800 })] }),
  ...Tbl(['Version', 'Date', 'Description'], [['1.0', '8 December 2026', 'First issue, covering the web application and the Android app.'], [VERSION, DATE, 'Adds the in-app Help & Support centre (Chapter 23), problem reporting and the daily report download (17.4).']], [14, 22, 64], { size: 19 }),
];

// ── Table of contents
const toc = [
  new Paragraph({ pageBreakBefore: true, spacing: { after: 240 }, children: [new TextRun({ text: 'Contents', font: FONT_H, size: 40, color: C.e800, bold: true })] }),
  ...L.headings.filter((h) => h.text !== 'Document information').map((h) => new Paragraph({
    tabStops: [{ type: 'right', position: TEXT_W, leader: 'dot' }],
    spacing: { before: h.level === 1 ? 140 : 0, after: h.level === 1 ? 40 : 20 },
    indent: { left: h.level === 1 ? 0 : 400 },
    keepNext: h.level === 1,
    children: [
      new InternalHyperlink({ anchor: h.id, children: [new TextRun({ text: h.text, bold: h.level === 1, color: h.level === 1 ? C.e800 : C.ink, size: h.level === 1 ? 22 : 20 })] }),
      new TextRun({ text: '\t', size: h.level === 1 ? 22 : 20 }),
      new TextRun({ text: `{{PG:${h.id}}}`, bold: h.level === 1, size: h.level === 1 ? 22 : 20, color: h.level === 1 ? C.e800 : C.ink }),
    ],
  })),
];

const header = new Header({ children: [new Paragraph({
  border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: C.g500, space: 4 } },
  tabStops: [{ type: 'right', position: TEXT_W }],
  children: [new TextRun({ text: 'PharmAxis', bold: true, color: C.e800, size: 17, font: FONT_B }), new TextRun({ text: ` User Manual · Version ${VERSION}`, color: C.grey, size: 17, font: FONT_B }), new TextRun({ text: `\t${DATE}`, color: C.grey, size: 17, font: FONT_B })],
})] });
const footer = new Footer({ children: [new Paragraph({
  tabStops: [{ type: 'right', position: TEXT_W }],
  border: { top: { style: BorderStyle.SINGLE, size: 4, color: C.line, space: 4 } },
  children: [new TextRun({ text: 'Screens show demonstration data.', color: C.grey, size: 16 }),
    new TextRun({ children: ['\tPage ', PageNumber.CURRENT, ' of ', PageNumber.TOTAL_PAGES], color: C.e800, size: 17, bold: true })],
})] });

const page = { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134, header: 560, footer: 560 } };

const doc = new Document({
  creator: 'PharmAxis', title: 'PharmAxis User Manual', description: `PharmAxis User Manual, version ${VERSION}`,
  features: { updateFields: true },
  styles: {
    default: {
      document: { run: { font: FONT_B, size: 21, color: C.ink }, paragraph: { spacing: { line: 276, lineRule: 'auto' } } },
      heading1: { run: { font: FONT_H, size: 40, bold: true, color: C.e800 }, paragraph: { spacing: { before: 0, after: 240 }, keepNext: true, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: C.g500, space: 6 } } } },
      heading2: { run: { font: FONT_H, size: 28, bold: true, color: C.e700 }, paragraph: { spacing: { before: 320, after: 120 }, keepNext: true } },
      heading3: { run: { font: FONT_H, size: 23, bold: true, color: C.g700 }, paragraph: { spacing: { before: 220, after: 80 }, keepNext: true } },
    },
    paragraphStyles: [
      { id: 'Caption', name: 'Caption', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT_B, size: 18, italics: true, color: C.ink2 }, paragraph: { spacing: { before: 60, after: 160 } } },
    ],
  },
  numbering: { config: [
    { reference: 'steps', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { run: { bold: true, color: C.e700 }, paragraph: { indent: { left: 440, hanging: 360 } } } }] },
    { reference: 'bullets', levels: [
      { level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { run: { color: C.g600 }, paragraph: { indent: { left: 440, hanging: 300 } } } },
      { level: 1, format: LevelFormat.BULLET, text: '–', alignment: AlignmentType.LEFT, style: { run: { color: C.g600 }, paragraph: { indent: { left: 880, hanging: 300 } } } },
      { level: 2, format: LevelFormat.BULLET, text: '·', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 1320, hanging: 300 } } } },
    ] },
  ] },
  sections: [
    { properties: { page }, children: cover },
    { properties: { page }, headers: { default: header }, footers: { default: footer }, children: [...info, ...toc, ...body] },
  ],
});

fs.mkdirSync(path.dirname(OUT), { recursive: true });
Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(OUT, buf);
  fs.writeFileSync(path.join(__dirname, 'out', 'headings.json'), JSON.stringify(L.headings));
  console.log('wrote', OUT, buf.length, 'bytes;', L.figCount(), 'figures');
  const all = fs.readdirSync(path.join(__dirname, 'img')).map((f) => f.replace('.jpg', ''));
  console.log('unused images:', all.filter((n) => !L.usedFigs.includes(n)).join(' '));
});
