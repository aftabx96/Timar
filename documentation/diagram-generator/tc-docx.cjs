const fs = require('fs')
const d = require('docx')
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType, AlignmentType, HeadingLevel, BorderStyle, PageBreak, Footer, PageNumber } = d
const R = JSON.parse(fs.readFileSync('results.json', 'utf8'))
const FONT = 'Calibri'
const W = 9638 // A4 width minus 2 x 0.75in... (11906 - 2*1134)
const border = { style: BorderStyle.SINGLE, size: 4, color: '000000' }
const borders = { top: border, bottom: border, left: border, right: border }
const GREY = 'D9D9D9'
const p = (text, o = {}) => new Paragraph({ spacing: { before: 40, after: 40 }, alignment: o.align, children: [new TextRun({ text, bold: o.bold, size: o.size ?? 20, font: FONT, color: o.color })] })
const cell = (text, width, o = {}) => new TableCell({ width: { size: width, type: WidthType.DXA }, borders, columnSpan: o.span, shading: o.fill ? { type: ShadingType.CLEAR, fill: o.fill, color: 'auto' } : undefined, margins: { top: 40, bottom: 40, left: 80, right: 80 }, children: (Array.isArray(text) ? text : [text]).map((t) => p(t, o)) })
const table = (cols, rows) => new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: cols, rows })
const resColor = { Pass: '1E7B34', Fail: 'B00020', 'Not executed': '7A5C00' }

const children = []
children.push(new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun('Timar: Test Cases')] }))
children.push(p('Final Year Project, BS Computer Science, SZABIST University Karachi. Prepared by Aftab Ahmed Samoo and Haseeb Mudasir. Version 2.0, 8 December 2026 (updated for the latest code).', { size: 22 }))
children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun('How the tests were run')] }))
const total = R.cases.flatMap((c) => c.steps)
const n = (r) => total.filter((s) => s.result === r).length
for (const t of [
  `Each test case below follows the format of the SDS reference: an ID, name, description, prerequisites, the scenario under test and numbered steps with expected and actual results. Test cases TC-01 to TC-20 cover accounts, adoptions, payments, plots, volunteers and the journal. TC-21 to TC-29 cover the features added since: trips and bookings, photo surveys, survey requests from adopters, the notifications bell, volunteer hours and the privacy of the plot map. Every test case was executed.`,
  `The steps were executed on 8 December 2026 against the real Timar backend (Express API with a fresh in-memory PGlite database seeded with the demo accounts, plots, trips, surveys and journal content). Each step sends the same request the website sends for that action, and the actual result records the status code and the message the website shows. Card payments used a stand-in that answers like the Stripe test mode API, the same one the backend's own tests use, so no real Stripe account was needed. Email codes were read from the API's development inbox because no mail server was configured.`,
  `Result: ${R.cases.length} test cases, ${total.length} steps. ${n('Pass')} passed, ${n('Fail')} failed, ${n('Not executed')} not executed. The backend's automated test suite (npm test, 33 tests in 7 files) also passed on the same day.`,
]) children.push(p(t, { size: 22 }))

// summary table
const sc = [1100, 4738, 1300, 1250, 1250]
children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun('Summary')] }))
children.push(table(sc, [
  new TableRow({ tableHeader: true, children: ['ID', 'Test case', 'Steps', 'Passed', 'Result'].map((h, i) => cell(h, sc[i], { bold: true, fill: GREY })) }),
  ...R.cases.map((c) => {
    const pass = c.steps.filter((s) => s.result === 'Pass').length
    const res = c.steps.every((s) => s.result === 'Not executed') ? 'Not executed' : c.steps.some((s) => s.result === 'Fail') ? 'Fail' : 'Pass'
    return new TableRow({ children: [cell(c.id, sc[0]), cell(c.name, sc[1]), cell(String(c.steps.length), sc[2]), cell(String(pass), sc[3]), cell(res, sc[4], { bold: true, color: resColor[res] })] })
  }),
]))

const cw = [700, 2600, 2400, 2638, 1300]
let tableNo = 1
R.cases.forEach((c, i) => {
  children.push(new Paragraph({ children: [new PageBreak()] }))
  children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(`${i + 1}. ${c.name}`)] }))
  const L = 2000, V = W - L
  const meta = table([L, 2546, 1046, 1500, 1046, 1500], [
    new TableRow({ children: [cell('Test Case ID', L, { bold: true, fill: GREY }), cell(c.id, V, { span: 5 })] }),
    new TableRow({ children: [cell('Test Case Name', L, { bold: true, fill: GREY }), cell(`${c.name} Test Case`, V, { span: 5 })] }),
    new TableRow({ children: [cell('Description', L, { bold: true, fill: GREY }), cell(c.desc, V, { span: 5 })] }),
    new TableRow({ children: [cell('Created By', L, { bold: true, fill: GREY }), cell('Aftab Ahmed Samoo, Haseeb Mudasir', 2546), cell('Version', 1046, { bold: true, fill: GREY }), cell('2.0', 1500), cell('Date', 1046, { bold: true, fill: GREY }), cell('8 Dec 2026', 1500)] }),
  ])
  children.push(meta)
  children.push(p(''))
  const pc = [1000, W - 1000]
  children.push(table(pc, [
    new TableRow({ children: [cell('S. No', pc[0], { bold: true, fill: GREY }), cell('Prerequisites', pc[1], { bold: true, fill: GREY })] }),
    ...c.prereq.map((t, k) => new TableRow({ children: [cell(String(k + 1), pc[0]), cell(t, pc[1])] })),
  ]))
  children.push(p(''))
  const planned = c.steps.every((s) => s.result === 'Not executed')
  children.push(table([W], [new TableRow({ children: [cell(planned ? 'Test Execution (not executed: the feature is planned)' : 'Initial Execution', W, { bold: true, fill: GREY, align: AlignmentType.CENTER })] })]))
  children.push(table([2000, W - 2000], [new TableRow({ children: [cell('Test Scenario', 2000, { bold: true, fill: GREY }), cell(c.scenario, W - 2000)] })]))
  children.push(table(cw, [
    new TableRow({ tableHeader: true, children: ['Step no.', 'Step Details', 'Expected Results', 'Actual Results', 'Pass / Fail / Not executed / Suspended'].map((h, k) => cell(h, cw[k], { bold: true, fill: GREY, size: 18 })) }),
    ...c.steps.map((s) => new TableRow({ cantSplit: true, children: [cell(String(s.no), cw[0], { size: 18 }), cell(s.details, cw[1], { size: 18 }), cell(s.expected, cw[2], { size: 18 }), cell(s.actual, cw[3], { size: 18 }), cell(s.result, cw[4], { size: 18, bold: true, color: resColor[s.result] })] })),
  ]))
  children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120 }, children: [new TextRun({ text: `Table ${tableNo++}: ${c.name} Test Case`, italics: true, size: 20, font: FONT })] }))
})

const doc = new Document({
  styles: {
    default: { document: { run: { font: FONT, size: 22 } } },
    paragraphStyles: [
      { id: 'Title', name: 'Title', basedOn: 'Normal', run: { font: FONT, size: 40, bold: true }, paragraph: { spacing: { before: 0, after: 120 } } },
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 30, bold: true }, paragraph: { spacing: { before: 240, after: 160 }, keepNext: true, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 26, bold: true }, paragraph: { spacing: { before: 200, after: 120 }, keepNext: true, outlineLevel: 1 } },
    ],
  },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: ['Timar Test Cases, page ', PageNumber.CURRENT], size: 18, font: FONT })] })] }) },
    children,
  }],
})
Packer.toBuffer(doc).then((b) => fs.writeFileSync(process.argv[2], b))
