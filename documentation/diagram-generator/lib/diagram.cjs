/*
  Small diagram builder: describe nodes and edges, lay them out with ELK (orthogonal routing),
  and write a draw.io file with exact geometry, so the file opens in draw.io looking like the PNG.
*/
const ELK = require('elkjs')
const elk = new ELK()

// Arial/Helvetica advance widths (per 1000 em), close enough to size boxes
const W = {}
const set = (chars, w) => [...chars].forEach((c) => (W[c] = w))
set('abcdeghknopqsuvxyz', 556); set('fjrt', 300); set('il', 222); set('mw', 800); set('ABCDEFGHKNOPQRSTUVXYZ', 680); set('IJ', 300); set('LJ', 556); set('MW', 900)
set('0123456789', 556); set(' ', 278); set('.,:;!|\'', 278); set('()[]{}-/', 333); set('«»<>=+*_"', 584); set('@', 1015); set('#$%&?~^', 600)
const textW = (t, size = 12, bold = false) => [...String(t)].reduce((s, c) => s + (W[c] ?? 600), 0) * size / 1000 * (bold ? 1.15 : 1.08)
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const html = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// wraps text into lines no wider than max px
function wrap(text, max, size = 12, bold = false) {
  const out = []
  for (const para of String(text).split('\n')) {
    let line = ''
    for (const w of para.split(' ')) {
      const t = line ? `${line} ${w}` : w
      if (line && textW(t, size, bold) > max) { out.push(line); line = w } else line = t
    }
    out.push(line)
  }
  return out
}

const INK = '#000000'
const PLAN = 'dashed=1;dashPattern=6 4;fillColor=#F2F2F2;strokeColor=#666666;fontColor=#555555;'
const FONT = 'fontFamily=Helvetica;'

/* ---------- node sizing and drawio styles ---------- */

function prepare(n) {
  const k = n.kind ?? 'state'
  if (k === 'initial') return { w: 24, h: 24 }
  if (k === 'final') return { w: 28, h: 28 }
  if (k === 'state') {
    const lines = wrap(n.label, n.max ?? 150, 12, true)
    const body = (n.body ?? []).flatMap((b) => wrap(b, n.max ?? 190, 11))
    const w = Math.max(...lines.map((l) => textW(l, 12, true)), ...body.map((l) => textW(l, 11))) + 40
    const h = lines.length * 15 + (body.length ? body.length * 14 + 14 : 0) + 18
    n.value = `<b>${lines.map(html).join('<br>')}</b>` + (body.length ? `<hr size="1" style="border:none;border-top:1px solid ${n.planned ? '#666' : '#000'};margin:5px 0 4px">` + `<div style="text-align:left;font-size:11px">${body.map(html).join('<br>')}</div>` : '')
    n.style = `rounded=1;arcSize=${body.length ? 12 : 30};whiteSpace=nowrap;html=1;fillColor=#FFFFFF;strokeColor=${INK};fontColor=${INK};fontSize=12;${FONT}` + (n.planned ? PLAN : '')
    return { w: Math.max(w, 90), h: Math.max(h, 40) }
  }
  if (k === 'note') {
    const lines = n.label.split('\n').flatMap((l) => wrap(l, n.max ?? 200, 11))
    n.value = lines.map(html).join('<br>')
    n.style = `shape=note;size=14;whiteSpace=wrap;html=1;align=left;spacingLeft=6;fillColor=#FFFDE8;strokeColor=#666666;fontColor=#333333;fontSize=11;${FONT}`
    return { w: Math.max(...lines.map((l) => textW(l, 11))) + 30, h: lines.length * 14 + 16 }
  }
  if (k === 'class') {
    const attrs = n.attrs ?? [], ops = n.ops ?? []
    const head = [...(n.stereo ? [`«${n.stereo}»`] : []), n.label]
    const w = Math.max(...head.map((t) => textW(t, 12, true)), ...attrs.map((t) => textW(t, 11)), ...ops.map((t) => textW(t, 11))) + 22
    const p = (t) => `<p style="margin:0;margin-left:6px;font-size:11px;text-align:left">${html(t)}</p>`
    const hr = `<hr size="1" style="border:none;border-top:1px solid ${n.planned ? '#666' : '#000'};margin:3px 0">`
    n.value = `<p style="margin:0;margin-top:5px;text-align:center">${n.stereo ? `<i style="font-size:11px">«${html(n.stereo)}»</i><br>` : ''}<b>${html(n.label)}</b></p>` + hr + attrs.map(p).join('') + (n.enum ? '' : hr + ops.map(p).join(''))
    n.style = `verticalAlign=top;align=left;overflow=fill;html=1;whiteSpace=nowrap;fillColor=#FFFFFF;strokeColor=${INK};fontColor=${INK};fontSize=12;${FONT}` + (n.planned ? PLAN : '')
    const h = 10 + head.length * 15 + 7 + attrs.length * 14 + (n.enum ? 4 : 7 + ops.length * 14 + 6)
    return { w: Math.max(w, 120), h }
  }
  if (k === 'component' || k === 'external' || k === 'db' || k === 'artifact') {
    const stereo = n.stereo ?? { component: 'component', external: 'external system', db: 'database', artifact: 'artifact' }[k]
    const lines = wrap(n.label, n.max ?? 150, 12, true)
    const sub = n.sub ? wrap(n.sub, n.max ?? 170, 10) : []
    n.value = `<i style="font-size:10px">«${html(stereo)}»</i><br><b>${lines.map(html).join('<br>')}</b>` + (sub.length ? `<br><span style="font-size:10px;color:${n.planned ? '#555' : '#333'}">${sub.map(html).join('<br>')}</span>` : '')
    const base = `whiteSpace=nowrap;html=1;fillColor=#FFFFFF;strokeColor=${INK};fontColor=${INK};fontSize=12;${FONT}`
    n.style = (k === 'db' ? `shape=cylinder;boundedLbl=1;backgroundOutline=1;size=10;${base}` : k === 'artifact' ? `shape=note;size=12;${base}` : `${base}${k === 'component' ? 'spacingRight=18;' : 'rounded=0;'}`) + (n.planned ? PLAN : '')
    const w = Math.max(textW(`«${stereo}»`, 10), ...lines.map((l) => textW(l, 12, true)), ...sub.map((l) => textW(l, 10))) + (k === 'component' ? 48 : 28)
    return { w: Math.max(w, 110), h: 18 + 13 + lines.length * 15 + sub.length * 13 + (k === 'db' ? 22 : 0) }
  }
  if (k === 'actor') return { w: 40, h: 74 }
  if (k === 'group') return null
  throw new Error('kind ' + k)
}

/* ---------- layout ---------- */

async function build(spec) {
  const byId = {}
  const toElk = (n) => {
    byId[n.id] = n
    if (n.children) {
      const head = n.label ? (n.stereo ? 34 : 24) : 6
      return { id: n.id, layoutOptions: { 'elk.padding': `[top=${head + 14},left=16,bottom=16,right=16]`, ...(n.options ?? {}) }, children: n.children.map(toElk) }
    }
    const s = prepare(n)
    n.w = n.w ?? s.w; n.h = n.h ?? s.h
    return { id: n.id, width: n.w, height: n.h, ...(n.kind === 'actor' ? { labels: [{ text: n.label, width: textW(n.label, 12, true) + 4, height: 16 }], layoutOptions: { 'elk.nodeLabels.placement': 'OUTSIDE V_BOTTOM H_CENTER' } } : {}) }
  }
  const lab = (text, place, size = 11) => {
    const lines = String(text).split('\n')
    return { text, width: Math.max(...lines.map((l) => textW(l, size))) + 8, height: lines.length * 13 + 4, layoutOptions: { 'elk.edgeLabels.placement': place } }
  }
  // find back edges with a depth first walk in the order edges are listed, and lay them out reversed,
  // so the main flow runs top to bottom
  const parentN = {}
  const mark = (list, par) => list.forEach((n) => { parentN[n.id] = par; if (n.children) mark(n.children, n.id) })
  mark(spec.nodes, null)
  const ancestors = (id) => { const a = []; let p = parentN[id]; while (p) { a.push(p); p = parentN[p] } return a }
  const out = {}
  spec.edges.forEach((e, i) => (out[e.from] ??= []).push(i))
  const state = {}
  const visit = (id) => {
    state[id] = 1
    const own = [id, ...ancestors(id).filter((a) => !state[a])]
    own.forEach((a) => (state[a] = 1))
    for (const src of own) for (const i of out[src] ?? []) {
      const e = spec.edges[i]
      if (e.from === e.to || e.back !== undefined) continue
      const t = e.to
      if (state[t] === 1 || ancestors(t).some((a) => a === id)) { if (state[t] === 1) e.back = true; continue }
      e.back = false
      if (!state[t]) visit(t)
    }
    state[id] = 2
  }
  const starts = []
  const all = []; const flat = (l) => l.forEach((n) => { all.push(n.id); if (n.children) flat(n.children) }); flat(spec.nodes)
  for (const id of all) if (byId[id]?.kind === 'initial') starts.push(id)
  ;[...starts, ...all].forEach((id) => { if (!state[id]) visit(id) })
  const graph = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': spec.direction ?? 'DOWN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.json.edgeCoords': 'ROOT',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.spacing.nodeNode': String(spec.nodeSpacing ?? 40),
      'elk.layered.spacing.nodeNodeBetweenLayers': String(spec.layerSpacing ?? 50),
      'elk.spacing.edgeNode': '20',
      'elk.spacing.edgeEdge': '14',
      'elk.layered.spacing.edgeNodeBetweenLayers': '20',
      'elk.layered.spacing.edgeEdgeBetweenLayers': '12',
      'elk.spacing.edgeLabel': '3',
      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.layered.cycleBreaking.strategy': spec.cycle ?? 'DEPTH_FIRST',
      'elk.padding': '[top=10,left=10,bottom=10,right=10]',
      ...(spec.options ?? {}),
    },
    children: spec.nodes.map(toElk),
    edges: spec.edges.map((e, i) => ({
      id: `e${i}`,
      sources: [e.back ? e.to : e.from],
      targets: [e.back ? e.from : e.to],
      labels: [
        ...(e.label ? [lab(e.label, 'CENTER')] : []),
        ...(e.tail ? [lab(e.tail, e.back ? 'HEAD' : 'TAIL', 11)] : []),
        ...(e.head ? [lab(e.head, e.back ? 'TAIL' : 'HEAD', 11)] : []),
      ],
      ...(e.options ? { layoutOptions: e.options } : {}),
    })),
  }
  const r = await elk.layout(graph)
  return toDrawio(spec, r, byId)
}

/* ---------- draw.io output ---------- */

function toDrawio(spec, r, byId) {
  const cells = []
  const add = (s) => cells.push(s)
  const titleH = spec.title ? (spec.subtitle ? 64 : 40) : 0
  const OX = 20, OY = 20 + titleH
  if (spec.title) {
    add(`<mxCell id="title" value="${esc(`<b style="font-size:20px">${html(spec.title)}</b>` + (spec.subtitle ? `<br><span style="font-size:12px;color:#444">${html(spec.subtitle)}</span>` : ''))}" style="text;strokeColor=none;fillColor=none;html=1;align=left;verticalAlign=top;whiteSpace=nowrap;fontColor=#000000;${FONT}strokeColor=none;fillColor=none;" vertex="1" parent="1"><mxGeometry x="${OX}" y="10" width="${Math.max(400, textW(spec.subtitle ?? '', 12) + 20)}" height="${titleH}" as="geometry"/></mxCell>`)
  }
  const abs = {}
  const parentOf = {}
  const walk = (list, px, py, parent) => {
    for (const c of list) {
      parentOf[c.id] = parent
      const n = byId[c.id]
      const ax = px + c.x, ay = py + c.y
      abs[c.id] = { x: ax, y: ay, w: c.width, h: c.height }
      const rel = parent === '1' ? { x: ax + OX, y: ay + OY } : { x: c.x, y: c.y }
      const geo = `<mxGeometry x="${rel.x}" y="${rel.y}" width="${c.width}" height="${c.height}" as="geometry"/>`
      if (n.children) {
        const label = n.label ? (n.stereo ? `<i style="font-size:10px">«${html(n.stereo)}»</i><br>` : '') + `<b>${html(n.label)}</b>` : ''
        const st = n.kind === 'state' || n.kind === 'composite'
          ? `rounded=1;arcSize=${Math.min(8, 1600 / Math.max(c.width, c.height))};`
          : n.frame ? 'shape=folder;tabWidth=' + Math.round(textW(n.label, 12, true) + 24) + ';tabHeight=22;tabPosition=left;' : 'rounded=0;'
        add(`<mxCell id="${c.id}" value="${esc(label)}" style="${st}container=1;collapsible=0;html=1;whiteSpace=wrap;verticalAlign=top;align=left;spacingLeft=10;spacingTop=${n.frame ? 0 : 2};fillColor=${n.fill ?? '#FFFFFF'};strokeColor=${n.planned ? '#666666' : INK};fontColor=${INK};fontSize=12;${FONT}${n.dashed || n.planned ? 'dashed=1;dashPattern=6 4;' : ''}" vertex="1" parent="${parent}">${geo}</mxCell>`)
        walk(c.children, ax, ay, c.id)
        continue
      }
      const k = n.kind ?? 'state'
      if (k === 'initial') add(`<mxCell id="${c.id}" value="" style="shape=ellipse;perimeter=ellipsePerimeter;html=1;fillColor=#000000;strokeColor=#000000;" vertex="1" parent="${parent}">${geo}</mxCell>`)
      else if (k === 'final') {
        add(`<mxCell id="${c.id}" value="" style="shape=ellipse;perimeter=ellipsePerimeter;html=1;fillColor=#FFFFFF;strokeColor=#000000;strokeWidth=1.5;" vertex="1" parent="${parent}">${geo}</mxCell>`)
        add(`<mxCell id="${c.id}-in" value="" style="shape=ellipse;perimeter=ellipsePerimeter;html=1;fillColor=#000000;strokeColor=#000000;connectable=0;" vertex="1" parent="${c.id}"><mxGeometry x="6" y="6" width="${c.width - 12}" height="${c.height - 12}" as="geometry"/></mxCell>`)
      } else if (k === 'actor') {
        add(`<mxCell id="${c.id}" value="${esc(n.label)}" style="shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;html=1;fontStyle=1;fillColor=#FFFFFF;strokeColor=#000000;fontColor=#000000;strokeWidth=1.5;${FONT}" vertex="1" parent="${parent}">${geo}</mxCell>`)
      } else {
        add(`<mxCell id="${c.id}" value="${esc(n.value)}" style="${n.style}" vertex="1" parent="${parent}">${geo}</mxCell>`)
        if (k === 'component') {
          // the UML component icon in the top right corner
          const ix = c.width - 26, iy = 8, sc = n.planned ? '#666666' : INK
          add(`<mxCell id="${c.id}-i" value="" style="rounded=0;html=1;fillColor=#FFFFFF;strokeColor=${sc};connectable=0;" vertex="1" parent="${c.id}"><mxGeometry x="${ix}" y="${iy}" width="16" height="18" as="geometry"/></mxCell>`)
          add(`<mxCell id="${c.id}-i1" value="" style="rounded=0;html=1;fillColor=#FFFFFF;strokeColor=${sc};connectable=0;" vertex="1" parent="${c.id}"><mxGeometry x="${ix - 4}" y="${iy + 3}" width="8" height="4" as="geometry"/></mxCell>`)
          add(`<mxCell id="${c.id}-i2" value="" style="rounded=0;html=1;fillColor=#FFFFFF;strokeColor=${sc};connectable=0;" vertex="1" parent="${c.id}"><mxGeometry x="${ix - 4}" y="${iy + 11}" width="8" height="4" as="geometry"/></mxCell>`)
        }
      }
    }
  }
  walk(r.children, 0, 0, '1')

  const EDGE = {
    transition: 'endArrow=open;endSize=10;',
    assoc: 'endArrow=none;',
    nav: 'endArrow=open;endSize=10;',
    inherit: 'endArrow=block;endFill=0;endSize=14;',
    compose: 'startArrow=diamondThin;startFill=1;startSize=16;endArrow=none;',
    aggregate: 'startArrow=diamondThin;startFill=0;startSize=16;endArrow=none;',
    depend: 'dashed=1;dashPattern=6 4;endArrow=open;endSize=10;',
    flow: 'endArrow=classic;endSize=8;',
  }
  r.edges.forEach((e, i) => {
    const spec_e = spec.edges[i]
    const sec = e.sections[0]
    // ELK gives an edge's points relative to the lowest container holding both ends
    const chain = (id) => { const out = []; let p = parentOf[id]; while (p && p !== '1') { out.push(p); p = parentOf[p] } return out }
    const up = chain(spec_e.from), up2 = new Set(chain(spec_e.to))
    const lca = spec_e.from === spec_e.to ? parentOf[spec_e.from] : up.find((x) => up2.has(x) || x === spec_e.to) ?? (up2.has(spec_e.from) ? spec_e.from : null)
    const off = lca && lca !== '1' && abs[lca] ? abs[lca] : { x: 0, y: 0 }
    const sh = (p) => ({ x: p.x + off.x, y: p.y + off.y })
    const pts = [sec.startPoint, ...(sec.bendPoints ?? []), sec.endPoint].map(sh)
    if (spec_e.back) pts.reverse()
    for (const l of e.labels ?? []) { l.x += off.x; l.y += off.y }
    const s = abs[spec_e.from], t = abs[spec_e.to]
    const fx = (p, b) => Math.min(1, Math.max(0, (p.x - b.x) / b.w)).toFixed(4)
    const fy = (p, b) => Math.min(1, Math.max(0, (p.y - b.y) / b.h)).toFixed(4)
    const kind = spec_e.kind ?? 'transition'
    const col = spec_e.planned ? '#666666' : INK
    const style = `edgeStyle=none;rounded=0;html=1;${EDGE[kind]}strokeColor=${col};fontColor=${col};${spec_e.planned && kind !== 'depend' ? 'dashed=1;dashPattern=6 4;' : ''}exitX=${fx(pts[0], s)};exitY=${fy(pts[0], s)};exitDx=0;exitDy=0;exitPerimeter=0;entryX=${fx(pts.at(-1), t)};entryY=${fy(pts.at(-1), t)};entryDx=0;entryDy=0;entryPerimeter=0;`
    const wp = pts.slice(1, -1).map((p) => `<mxPoint x="${p.x + OX}" y="${p.y + OY}"/>`).join('')
    add(`<mxCell id="${e.id}" value="" style="${style}" edge="1" parent="1" source="${spec_e.from}" target="${spec_e.to}"><mxGeometry relative="1" as="geometry">${wp ? `<Array as="points">${wp}</Array>` : ''}</mxGeometry></mxCell>`)
    // labels: child text cells placed where ELK put them (offset from the matching point on the path)
    const segs = []
    let total = 0
    for (let k = 1; k < pts.length; k++) { const L = Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y); segs.push(L); total += L }
    const at = (frac) => {
      let d = total * frac
      for (let k = 0; k < segs.length; k++) {
        if (d <= segs[k] || k === segs.length - 1) { const f = segs[k] ? Math.min(1, d / segs[k]) : 0; return { x: pts[k].x + (pts[k + 1].x - pts[k].x) * f, y: pts[k].y + (pts[k + 1].y - pts[k].y) * f } }
        d -= segs[k]
      }
    }
    ;(e.labels ?? []).forEach((l, j) => {
      const place = l.layoutOptions['elk.edgeLabels.placement']
      const rx = (place === 'TAIL' ? -1 : place === 'HEAD' ? 1 : 0) * (spec_e.back ? -1 : 1)
      const anchor = at((rx + 1) / 2)
      const cx = l.x + l.width / 2, cy = l.y + l.height / 2
      const value = String(l.text).split('\n').map(html).join('<br>')
      add(`<mxCell id="${e.id}-l${j}" value="${esc(value)}" style="text;strokeColor=none;fillColor=none;html=1;align=center;verticalAlign=middle;resizable=0;points=[];labelBackgroundColor=#FFFFFF;fontSize=11;fontColor=${col};${FONT}" vertex="1" connectable="0" parent="${e.id}"><mxGeometry x="${rx}" relative="1" as="geometry"><mxPoint x="${(cx - anchor.x).toFixed(1)}" y="${(cy - anchor.y).toFixed(1)}" as="offset"/></mxGeometry></mxCell>`)
    })
  })

  // legend under the diagram
  let H = r.height + OY + 10
  if (spec.legend) {
    let x = OX
    const y = H + 10
    spec.legend.forEach(([style, w, h, text], i) => {
      add(`<mxCell id="lg${i}" value="" style="${style}" vertex="1" parent="1"><mxGeometry x="${x}" y="${y + (20 - h) / 2}" width="${w}" height="${h}" as="geometry"/></mxCell>`)
      add(`<mxCell id="lgt${i}" value="${esc(text)}" style="text;strokeColor=none;fillColor=none;html=1;align=left;verticalAlign=middle;fontSize=11;fontColor=#333333;${FONT}" vertex="1" parent="1"><mxGeometry x="${x + w + 8}" y="${y}" width="${textW(text, 11) + 10}" height="20" as="geometry"/></mxCell>`)
      x += w + 8 + textW(text, 11) + 34
    })
    H = y + 30
  }
  const pw = Math.ceil(r.width + 2 * OX), ph = Math.ceil(H + 20)
  return `<mxfile host="drawio" agent="Timar diagrams" version="24.7.17"><diagram id="${spec.id}" name="${esc(spec.name)}"><mxGraphModel dx="${pw}" dy="${ph}" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="${pw}" pageHeight="${ph}" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells.join('')}</root></mxGraphModel></diagram></mxfile>`
}

const LEGEND = {
  planned: [`rounded=1;arcSize=30;html=1;${PLAN}`, 40, 18, 'Planned (not built yet; the screen shows sample data)'],
  built: ['rounded=1;arcSize=30;html=1;fillColor=#FFFFFF;strokeColor=#000000;', 40, 18, 'Built (in the current code)'],
}
module.exports = { build, LEGEND, textW }
