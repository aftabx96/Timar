import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { PLOT_ATTRIBUTION, PLOT_TILES } from '../lib/sites'
import { MIN_CORNERS, area, distance, hectares, metres, perimeter, sides } from '../lib/measure'

/*
  Map in the plot form. "Set pin" mode: a click puts the plot's pin there. "Draw outline" mode: each
  click adds a corner of the plot's outline. If an outline is drawn and there is no pin yet, the pin
  goes in the middle of the outline. A plot outline has exactly four corners: after the fourth click
  it is finished, further clicks do nothing, and any corner can be dragged to adjust it ("Clear
  outline" starts again). Calls onChange({ lat, lng, boundary }) after every change.
  While drawing, every side shows its length in metres, a dashed line follows the cursor from the last
  corner with its length, and the perimeter and area show under the map.
*/

const pinIcon = L.divIcon({ className: '', iconSize: [0, 0], html: '<span class="site-pin is-selected"><span class="site-pin__dot"></span></span>' })
// corners are a little bigger than a dot so they are easy to grab and drag
const cornerIcon = L.divIcon({ className: 'plot-corner', iconSize: [14, 14], html: '<span></span>' })
// a new plot's map opens over Kaderu Island's mangrove forest, where most plots are
const KADERU_FOREST = [24.7795, 67.2525]
const round = (n) => Math.round(n * 1e6) / 1e6

// a small length label placed in the middle of a side
const lengthLabel = (a, b, text) =>
  L.marker([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], {
    interactive: false,
    icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<span class="edge-label">${text}</span>` }),
  })

const middle = (points) => [round(points.reduce((s, p) => s + p[0], 0) / points.length), round(points.reduce((s, p) => s + p[1], 0) / points.length)]

export default function PlotPickerMap({ lat, lng, boundary, onChange }) {
  const el = useRef(null)
  const map = useRef(null)
  const layer = useRef(null)
  const preview = useRef(null)
  const dragging = useRef(false)
  const [mode, setMode] = useState('pin')
  const state = useRef({ lat, lng, boundary, mode, onChange })
  state.current = { lat, lng, boundary, mode, onChange }

  const hasPin = lat !== '' && lat !== null && lng !== '' && lng !== null
  const points = boundary ?? []

  // the map, built once; clicks read the latest values from state.current
  useEffect(() => {
    const m = L.map(el.current, { zoomControl: false, maxZoom: 18, minZoom: 8 }) // the satellite images stop at 18; closer shows black
    L.control.zoom({ position: 'bottomright' }).addTo(m)
    L.control.scale({ metric: true, imperial: false, position: 'bottomleft', maxWidth: 140 }).addTo(m)
    m.attributionControl.setPrefix(false)
    L.tileLayer(PLOT_TILES, { attribution: PLOT_ATTRIBUTION, maxNativeZoom: 18 }).addTo(m)
    layer.current = L.layerGroup().addTo(m)
    preview.current = L.layerGroup().addTo(m)

    // in outline mode, a dashed line from the last corner to the cursor shows how long the next side is
    m.on('mousemove', (e) => {
      const { mode, boundary } = state.current
      const g = preview.current
      g.clearLayers()
      if (mode !== 'outline' || !boundary?.length || boundary.length >= MIN_CORNERS || dragging.current) return
      const from = boundary.at(-1)
      const to = [e.latlng.lat, e.latlng.lng]
      L.polyline([from, to], { color: '#f2f2ea', weight: 2, dashArray: '4 6', interactive: false }).addTo(g)
      lengthLabel(from, to, metres(distance(from, to))).addTo(g)
    })
    m.on('mouseout', () => preview.current.clearLayers())

    const s = state.current
    const start = s.boundary?.length ? s.boundary : s.lat !== '' && s.lat !== null ? [[Number(s.lat), Number(s.lng)]] : null
    if (start?.length > 1) m.fitBounds(L.latLngBounds(start), { padding: [70, 70], maxZoom: 18 })
    else if (start) m.setView(start[0], 17)
    else m.setView(KADERU_FOREST, 16)

    m.on('click', (e) => {
      const { mode, boundary, lat, onChange } = state.current
      const at = [round(e.latlng.lat), round(e.latlng.lng)]
      preview.current.clearLayers()
      if (mode === 'pin') {
        onChange({ lat: at[0], lng: at[1], boundary })
      } else {
        if ((boundary?.length ?? 0) >= MIN_CORNERS) return // finished: four corners, drag them to adjust
        const next = [...(boundary ?? []), at]
        const noPin = lat === '' || lat === null
        const pinAt = noPin && next.length >= MIN_CORNERS ? middle(next) : null
        onChange({ lat: pinAt ? pinAt[0] : state.current.lat, lng: pinAt ? pinAt[1] : state.current.lng, boundary: next })
      }
    })
    map.current = m
    return () => {
      m.remove()
      map.current = null
    }
  }, [])

  // redraw the pin and outline whenever they change
  useEffect(() => {
    const g = layer.current
    if (!g) return
    g.clearLayers()
    const shape = L.layerGroup().addTo(g)

    // the outline and its side lengths; called again while a corner is being dragged
    const drawShape = (corners) => {
      shape.clearLayers()
      if (corners.length >= MIN_CORNERS) L.polygon(corners, { color: '#f2f2ea', weight: 3, fillColor: '#9cc483', fillOpacity: 0.15, interactive: false }).addTo(shape)
      else if (corners.length >= 2) L.polyline(corners, { color: '#f2f2ea', weight: 3, dashArray: '6 6', interactive: false }).addTo(shape)
      sides(corners).forEach(([a, b]) => lengthLabel(a, b, metres(distance(a, b))).addTo(shape))
    }

    const live = [...(boundary ?? [])]
    drawShape(live)
    live.forEach((p, i) => {
      L.marker(p, { icon: cornerIcon, draggable: true, keyboard: false, title: 'Drag to move this corner' })
        .addTo(g)
        .on('dragstart', () => {
          dragging.current = true
          preview.current?.clearLayers()
        })
        .on('drag', (e) => {
          live[i] = [e.latlng.lat, e.latlng.lng]
          drawShape(live)
        })
        .on('dragend', (e) => {
          dragging.current = false
          const at = e.target.getLatLng()
          live[i] = [round(at.lat), round(at.lng)]
          const { lat, lng, onChange } = state.current
          onChange({ lat, lng, boundary: [...live] })
        })
    })
    if (hasPin) L.marker([Number(lat), Number(lng)], { icon: pinIcon, interactive: false }).addTo(g)
  }, [lat, lng, hasPin, boundary])

  const undo = () => onChange({ lat, lng, boundary: points.length > 1 ? points.slice(0, -1) : null })
  const clear = () => onChange({ lat, lng, boundary: null })

  const tab = (on) => `rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${on ? 'bg-ink text-paper' : 'text-ink-2 hover:text-ink'}`

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-full bg-paper-2 p-1" role="tablist" aria-label="What a click on the map does">
          <button type="button" role="tab" aria-selected={mode === 'pin'} onClick={() => setMode('pin')} className={tab(mode === 'pin')}>
            Set pin
          </button>
          <button type="button" role="tab" aria-selected={mode === 'outline'} onClick={() => setMode('outline')} className={tab(mode === 'outline')}>
            Draw outline
          </button>
        </div>
        {points.length ? (
          <>
            <button type="button" onClick={undo} className="link-grow pb-0.5 text-xs font-medium">
              Undo last point
            </button>
            <button type="button" onClick={clear} className="link-grow pb-0.5 text-xs font-medium text-rust">
              Clear outline
            </button>
          </>
        ) : null}
        <p className="ml-auto text-xs text-muted">
          {mode === 'pin'
            ? 'Click the map where the plot is.'
            : points.length < MIN_CORNERS
              ? `Click each corner of the plot. ${MIN_CORNERS - points.length} more ${MIN_CORNERS - points.length === 1 ? 'corner' : 'corners'} to close it.`
              : 'Outline done. Drag a corner to adjust it, or clear the outline to draw it again.'}
        </p>
      </div>
      <div className="overflow-hidden rounded-[16px] bg-ink">
        <div ref={el} className={`sites-map h-[340px] w-full ${mode === 'outline' && points.length >= MIN_CORNERS ? '' : 'cursor-crosshair'}`} role="application" aria-label="Map for setting the plot's pin and outline" />
      </div>
      {points.length >= 2 ? (
        <dl className="mt-2 flex flex-wrap gap-x-8 gap-y-1 text-sm">
          <div className="flex gap-2">
            <dt className="text-muted">{points.length >= MIN_CORNERS ? 'Perimeter' : 'Length so far'}</dt>
            <dd className="font-medium tabular-nums">{metres(perimeter(points))}</dd>
          </div>
          {points.length >= MIN_CORNERS ? (
            <div className="flex gap-2">
              <dt className="text-muted">Area</dt>
              <dd className="font-medium tabular-nums">{hectares(area(points))}</dd>
            </div>
          ) : null}
          <div className="flex gap-2">
            <dt className="text-muted">Sides</dt>
            <dd className="font-medium tabular-nums">{sides(points).length}</dd>
          </div>
        </dl>
      ) : mode === 'outline' ? (
        <p className="mt-2 text-sm text-muted">The scale bar in the corner shows distances. Each side's length appears as you draw.</p>
      ) : null}
    </div>
  )
}
