import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { PLOT_ATTRIBUTION, PLOT_TILES, SITES } from '../lib/sites'

/*
  Satellite map of the plots that have coordinates, one pin per plot with its code, and the plot's
  outline where one was drawn. Clicking a pin or outline calls onSelect with that plot; the selected
  plot's pin is filled in and its outline drawn stronger.
*/

const pin = (plot, selected) =>
  L.divIcon({
    className: '',
    iconSize: [0, 0],
    html: `<span class="site-pin${selected ? ' is-selected' : ''}">
      <span class="site-pin__dot"></span>
      <span class="site-pin__label">${plot.code}</span>
    </span>`,
  })

// plot outlines: canopy green, stronger when the plot is selected
const outlineStyle = (selected) => ({ color: selected ? '#f2f2ea' : '#c9e8a8', weight: selected ? 4 : 3, fillColor: '#9cc483', fillOpacity: selected ? 0.18 : 0.1 })

export default function PlotsMap({ plots, selectedId, onSelect, className = 'h-[360px]' }) {
  const el = useRef(null)
  const map = useRef(null)
  const markers = useRef({})
  const shapes = useRef({})
  const select = useRef(onSelect)
  select.current = onSelect

  const placed = plots.filter((p) => p.lat !== null && p.lng !== null)
  const key = plots.map((p) => `${p.id}:${p.lat}:${p.lng}:${p.code}:${JSON.stringify(p.boundary)}`).join('|')
  const outlined = plots.filter((p) => p.boundary?.length >= 4)

  // the map itself, built once
  useEffect(() => {
    const m = L.map(el.current, { zoomControl: false, scrollWheelZoom: false, maxZoom: 18, minZoom: 8 }) // the satellite images stop at 18
    L.control.zoom({ position: 'bottomright' }).addTo(m)
    m.attributionControl.setPrefix(false)
    L.tileLayer(PLOT_TILES, { attribution: PLOT_ATTRIBUTION, maxNativeZoom: 18 }).addTo(m)
    m.setView([SITES[0].lat, SITES[0].lng], SITES[0].zoom)
    // zoomed out, the pins sit close together and their codes overlap; show them on hover instead
    const far = () => el.current?.classList.toggle('is-far', m.getZoom() < 14)
    m.on('zoomend', far)
    far()
    map.current = m
    return () => {
      m.remove()
      map.current = null
    }
  }, [])

  // pins, redrawn when plots are added, moved or renamed
  useEffect(() => {
    const m = map.current
    if (!m) return
    Object.values(markers.current).forEach((mk) => mk.remove())
    Object.values(shapes.current).forEach((sh) => sh.remove())
    markers.current = {}
    shapes.current = {}
    outlined.forEach((p) => {
      shapes.current[p.id] = L.polygon(p.boundary, outlineStyle(p.id === selectedId))
        .addTo(m)
        .on('click', () => select.current?.(p))
    })
    placed.forEach((p) => {
      markers.current[p.id] = L.marker([p.lat, p.lng], { icon: pin(p, p.id === selectedId), keyboard: false, title: p.code })
        .addTo(m)
        .on('click', () => select.current?.(p))
    })
    // open zoomed in on the site with the most plots (Kaderu Island today), not the whole coast;
    // the other plots are a zoom out away
    const count = {}
    placed.forEach((p) => (count[p.site] = (count[p.site] ?? 0) + 1))
    const main = Object.keys(count).sort((a, b) => count[b] - count[a])[0]
    const near = placed.filter((p) => p.site === main)
    const points = [...near.map((p) => [p.lat, p.lng]), ...near.flatMap((p) => p.boundary ?? [])]
    if (points.length) m.fitBounds(L.latLngBounds(points), { padding: [56, 56], maxZoom: 17 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  // the selected pin is filled in, and the map moves to it
  useEffect(() => {
    placed.forEach((p) => markers.current[p.id]?.setIcon(pin(p, p.id === selectedId)))
    outlined.forEach((p) => shapes.current[p.id]?.setStyle(outlineStyle(p.id === selectedId)))
    const s = placed.find((p) => p.id === selectedId)
    if (s) map.current?.flyTo([s.lat, s.lng], 17, { duration: 1.2 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, key])

  return (
    <div className="relative overflow-hidden rounded-[20px] bg-ink">
      <div ref={el} className={`sites-map plots-map w-full ${className}`} role="region" aria-label="Satellite map of the plots" />
      {plots.length > placed.length ? (
        <p className="absolute left-3 top-3 z-[500] rounded-full bg-paper px-3 py-1.5 text-xs text-ink-2">
          {plots.length - placed.length} {plots.length - placed.length === 1 ? 'plot has' : 'plots have'} no pin yet
        </p>
      ) : null}
    </div>
  )
}
