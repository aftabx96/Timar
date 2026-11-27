// Small fetch wrapper for the Timar API. Errors carry the server's message, error code and field.
export class ApiError extends Error {
  constructor(message, { status, code, field, fields } = {}) {
    super(message)
    this.status = status
    this.code = code
    this.field = field
    this.fields = fields ?? {}
  }
}

// What to say when the server gave no message of its own, for example when it is down and the
// dev proxy answers instead, or the request never left the browser.
export const unreachable = () =>
  typeof navigator !== 'undefined' && navigator.onLine === false
    ? 'You are offline, so nothing was sent. Check your internet connection and try again.'
    : 'Could not reach the Timar server. It may be restarting; wait a few seconds and try again.'

export function fallbackMessage(status) {
  if (status === 401) return 'Your session has ended. Sign in again to continue.'
  if (status === 403) return 'Your account does not have access to this.'
  if (status === 404) return 'That item no longer exists. Reload the page to see the current list.'
  if (status === 413) return 'That is too large to send. Images must be under 2 MB.'
  if (status === 429) return 'Too many tries in a short time. Wait a minute and try again.'
  if (status === 502 || status === 503 || status === 504 || status === 500) return 'The Timar server is not responding, so nothing was saved. Wait a few seconds and try again.'
  return `The server answered with an unexpected error (${status}). Reload the page and try again.`
}

export async function api(method, path, body) {
  let res
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(unreachable(), { code: 'network' })
  }
  if (res.status === 204) return null
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const e = data.error ?? {}
    throw new ApiError(e.message || fallbackMessage(res.status), { status: res.status, code: e.code, field: e.field, fields: e.fields })
  }
  return data
}

export const get = (path) => api('GET', path)

/*
  Reads a photo or screenshot of any size and shrinks it in the browser: the longest side becomes at
  most maxSide pixels and it is saved as a JPEG, so a 10 MB phone photo goes up as a few hundred KB.
  Resolves to a data URL; rejects with a message that says what is wrong with the file.
*/
export async function readImage(file, { maxSide = 2000 } = {}) {
  const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`
  if (!file.type.startsWith('image/')) {
    throw new ApiError(`"${file.name}" is not an image. Choose a photo or screenshot (JPG, PNG or WebP).`)
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new ApiError(`"${file.name}" is ${mb(file.size)}, which is too big to open. Choose a photo under 25 MB, or take a screenshot of it.`)
  }
  let img
  try {
    img = await createImageBitmap(file)
  } catch {
    throw new ApiError(
      `Could not open "${file.name}". If it is an iPhone HEIC photo, take a screenshot of it, or set the camera to "Most Compatible", and try again.`,
    )
  }
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * scale)
  canvas.height = Math.round(img.height * scale)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff' // transparent PNGs get a white background instead of black
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  img.close?.()
  // lower the quality until it fits comfortably under the server's limit
  for (const quality of [0.85, 0.7, 0.55]) {
    const data = canvas.toDataURL('image/jpeg', quality)
    if (data.length < 3_000_000) return data
  }
  throw new ApiError(`"${file.name}" is still too large after shrinking. Crop it or take a screenshot instead.`)
}

// Reads an image file and uploads it; resolves to the stored URL.
export const uploadImage = (file) => readImage(file).then((data) => api('POST', '/uploads', { data })).then((r) => r.url)

export const formatDate = (iso, opts = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', opts)

// Article bodies are plain text: blank lines split paragraphs, "## " starts a subheading.
export function parseBody(body) {
  return body
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .flatMap((block) => {
      const lines = block.split('\n')
      if (lines[0].startsWith('## ')) {
        const rest = lines.slice(1).join(' ').trim()
        return [{ type: 'h', text: lines[0].slice(3).trim() }, ...(rest ? [{ type: 'p', text: rest }] : [])]
      }
      return [{ type: 'p', text: lines.join(' ') }]
    })
}
