/*
  Ground measurements for plot outlines drawn as [lat, lng] points.
  Distances use the haversine formula on a 6,371 km Earth. Areas flatten the outline around its
  middle (fine for plots a few hundred metres across) and use the shoelace formula.
*/

const R = 6371008.8 // metres
const rad = (d) => (d * Math.PI) / 180

// metres between two [lat, lng] points
export function distance([lat1, lng1], [lat2, lng2]) {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

// a plot outline closes once it has this many corners
export const MIN_CORNERS = 4

// the sides of an outline; a closed outline includes the side back to the start
export function sides(points) {
  const out = []
  for (let i = 1; i < points.length; i++) out.push([points[i - 1], points[i]])
  if (points.length >= MIN_CORNERS) out.push([points.at(-1), points[0]])
  return out
}

export const perimeter = (points) => sides(points).reduce((sum, [a, b]) => sum + distance(a, b), 0)

// square metres inside a closed outline
export function area(points) {
  if (points.length < MIN_CORNERS) return 0
  const lat0 = rad(points.reduce((s, p) => s + p[0], 0) / points.length)
  const xy = points.map(([lat, lng]) => [R * rad(lng) * Math.cos(lat0), R * rad(lat)])
  let twice = 0
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i]
    const [x2, y2] = xy[(i + 1) % xy.length]
    twice += x1 * y2 - x2 * y1
  }
  return Math.abs(twice) / 2
}

export const metres = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(2)} km`)

export const hectares = (m2) =>
  m2 < 10000 ? `${Math.round(m2).toLocaleString()} m²` : `${(m2 / 10000).toFixed(2)} ha (${Math.round(m2).toLocaleString()} m²)`
