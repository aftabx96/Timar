import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { PLOT_ATTRIBUTION, PLOT_TILES, SITES } from '../lib/sites'

/*
  Map in the plot form. "Set pin" mode: a click puts the plot's pin there. "Draw outline" mode: each
  click adds a corner of the plot's outline. If an outline is drawn and there is no pin yet, the pin
  goes in the middle of the outline. Calls onChange({ lat, lng, boundary }) after every change.
*/

const pinIcon = L.divIcon({ className: '', iconSize: [0, 0], html: '<span class="site-pin is-selected"><span class="site-pin__dot"></span></span>' })
const cornerIcon = L.divIcon({ className: '', iconSize: [10, 10], html: '<span style="display:block;width:10px;height:10px;border-radius:999px;background:#f2f2ea;border:2px solid #13291d"></span>' })
const round = (n) => Math.round(n * 1e6) / 1e6

const middle = (points) => [round(points.reduce((s, p) => s + p[0], 0) / points.length), round(points.reduce((s, p) => s + p[1], 0) / points.length)]

export default function PlotPickerMap({ lat, lng, boundary, onChange }) {
  const el = useRef(null)
  const map = useRef(null)
  const layer = useRef(null)
  const [mode, setMode] = useState('pin')
  const state = useRef({ lat, lng, boundary, mode, onChange })
  state.current = { lat, lng, boundary, mode, onChange }

  const hasPin = lat !== '' && lat !== null && lng !== '' && lng !== null
  const points = boundary ?? []

  // the map, built once; clicks read the latest values from state.current
  useEffect(() => {
    const m = L.map(el.current, { zoomControl: false, maxZoom: 19, minZoom: 8 })
    L.control.zoom({ position: 'bottomright' }).addTo(m)
    m.attributionControl.setPrefix(false)
    L.tileLayer(PLOT_TILES, { attribution: PLOT_ATTRIBUTION, maxNativeZoom: 18 }).addTo(m)
    layer.current = L.layerGroup().addTo(m)

    const s = state.current
    const start = s.boundary?.length ? s.boundary : s.lat !== '' && s.lat !== null ? [[Number(s.lat), Number(s.lng)]] : null
    if (start?.length > 1) m.fitBounds(L.latLngBounds(start), { padding: [40, 40], maxZoom: 16 })
    else if (start) m.setView(start[0], 15)
    else m.setView([SITES[0].lat, SITES[0].lng], SITES[0].zoom)

    m.on('click', (e) => {
      const { mode, boundary, lat, onChange } = state.current
      const at = [round(e.latlng.lat), round(e.latlng.lng)]
      if (mode === 'pin') {
        onChange({ lat: at[0], lng: at[1], boundary })
      } else {
        const next = [...(boundary ?? []), at]
        const noPin = lat === '' || lat === null
        const pinAt = noPin && next.length >= 3 ? middle(next) : null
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
    const corners = boundary ?? []
    if (corners.length >= 3) L.polygon(corners, { color: '#f2f2ea', weight: 3, fillColor: '#9cc483', fillOpacity: 0.15 }).addTo(g)
    else if (corners.length === 2) L.polyline(corners, { color: '#f2f2ea', weight: 3, dashArray: '6 6' }).addTo(g)
    corners.forEach((p) => L.marker(p, { icon: cornerIcon, interactive: false }).addTo(g))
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
            : points.length < 3
              ? `Click each corner of the plot. ${3 - points.length} more ${3 - points.length === 1 ? 'point' : 'points'} to close it.`
              : `Outline with ${points.length} points. Keep clicking to add corners.`}
        </p>
      </div>
      <div className="overflow-hidden rounded-[16px] bg-ink">
        <div ref={el} className="sites-map h-[340px] w-full cursor-crosshair" role="application" aria-label="Map for setting the plot's pin and outline" />
      </div>
    </div>
  )
}
