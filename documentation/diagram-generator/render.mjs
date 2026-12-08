// Renders .drawio files to PNG with mxGraph in headless Chrome.
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
const mx = fs.readFileSync(new URL('./node_modules/mxgraph/javascript/mxClient.min.js', import.meta.url), 'utf8')
const files = process.argv.slice(2)
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) })
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1200, height: 800 } })
await page.setContent(`<html><body style="margin:0;background:#fff"><div id="g" style="position:absolute;left:0;top:0"></div>
<script>window.mxLoadResources=false;window.mxLoadStylesheets=false;window.mxBasePath='.';</script></body></html>`)
await page.addScriptTag({ content: mx })

await page.evaluate(() => {
  const reg = (name, paint) => { function S() { mxShape.call(this) } mxUtils.extend(S, mxShape); S.prototype.paintVertexShape = function (c, x, y, w, h) { c.translate(x, y); paint.call(this, c, w, h) }; mxCellRenderer.registerShape(name, S) }
  reg('umlActor', function (c, w, h) { c.ellipse(w / 4, 0, w / 2, h / 4); c.fillAndStroke(); c.begin(); c.moveTo(w / 2, h / 4); c.lineTo(w / 2, (2 * h) / 3); c.moveTo(w / 2, h / 3); c.lineTo(0, h / 3); c.moveTo(w / 2, h / 3); c.lineTo(w, h / 3); c.moveTo(w / 2, (2 * h) / 3); c.lineTo(0, h); c.moveTo(w / 2, (2 * h) / 3); c.lineTo(w, h); c.end(); c.stroke() })
  reg('note', function (c, w, h) { const s = Math.min(Number(mxUtils.getValue(this.style, 'size', 30)), w, h); c.begin(); c.moveTo(0, 0); c.lineTo(w - s, 0); c.lineTo(w, s); c.lineTo(w, h); c.lineTo(0, h); c.close(); c.fillAndStroke(); c.begin(); c.moveTo(w - s, 0); c.lineTo(w - s, s); c.lineTo(w, s); c.end(); c.stroke() })
  reg('folder', function (c, w, h) { const tw = Number(mxUtils.getValue(this.style, 'tabWidth', 60)), th = Number(mxUtils.getValue(this.style, 'tabHeight', 20)); c.begin(); c.moveTo(0, th); c.lineTo(0, 0); c.lineTo(tw, 0); c.lineTo(tw, th); c.lineTo(w, th); c.lineTo(w, h); c.lineTo(0, h); c.close(); c.fillAndStroke() })
})
for (const f of files) {
  const xml = fs.readFileSync(f, 'utf8')
  const size = await page.evaluate((xml) => {
    const c = document.getElementById('g'); c.innerHTML = ''
    const doc = mxUtils.parseXml(xml)
    const model = doc.getElementsByTagName('mxGraphModel')[0]
    const graph = new mxGraph(c)
    graph.setHtmlLabels(true)
    graph.foldingEnabled = false
    const ss = graph.getStylesheet(), v = ss.getDefaultVertexStyle(), e = ss.getDefaultEdgeStyle()
    Object.assign(v, { fillColor: '#ffffff', strokeColor: '#000000', fontColor: '#000000', fontFamily: 'Helvetica', fontSize: 12 })
    Object.assign(e, { strokeColor: '#000000', fontColor: '#000000', fontFamily: 'Helvetica', fontSize: 11 })
    new mxCodec(doc).decode(model, graph.getModel())
    const b = graph.getGraphBounds()
    graph.view.setTranslate(-b.x + 20, -b.y + 20)
    const w = Math.ceil(b.width + 40), h = Math.ceil(b.height + 40)
    c.style.width = w + 'px'; c.style.height = h + 'px'
    return { w, h }
  }, xml)
  await page.setViewportSize({ width: size.w, height: size.h })
  await page.screenshot({ path: f.replace(/\.drawio$/, '.png'), clip: { x: 0, y: 0, width: size.w, height: size.h } })
  console.log('rendered', path.basename(f), size)
}
await browser.close()
